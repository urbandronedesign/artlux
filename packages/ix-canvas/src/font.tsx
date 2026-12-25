// The font of a Text: a file of the project, or a font of this PC by its name. Such a name says at once that it stays behind when the project travels, and one click brings the font along.
import { useContext, useState } from 'react';
import type { GraphNode, Value } from '@artlux/ix-contracts';
import { pcFonts, useFontFile } from '@artlux/ix-content/uses';
import { useApi } from './api.ts';
import { Act } from './fields.tsx';
import { FileField } from './files.tsx';
import { ContentContext } from './library-page.tsx';

const FILES = ['font' as const], FILE = /\.(ttf|otf|ttc|woff2?)$/i;
export function FontField({ node, value, label, put }: { node: GraphNode; value: string; label: string; put: (v: Value) => void }) {
  const api = useApi(), side = useContext(ContentContext), [busy, setBusy] = useState(false), [no, setNo] = useState<{ of: string; why: string } | null>(null);
  const was = { name: value.trim(), bold: node.set?.Bold === true, italic: node.set?.Italic === true }, only = was.name !== '' && !FILE.test(was.name);
  const uses = only ? pcFonts(api.project).find(f => f.name.toLowerCase() === was.name.toLowerCase() && f.bold === was.bold && f.italic === was.italic)?.at.length ?? 1 : 0;
  const bring = async () => {
    setBusy(true); setNo(null);
    const r = await side!.font!(was.name, was.bold, was.italic).catch((e: unknown) => ({ ok: false as const, reason: e instanceof Error ? e.message : String(e) }));
    setBusy(false);
    if (!r.ok) { if (r.reason) setNo({ of: was.name, why: r.reason }); return; }
    // The project may be another one by now, or this node may have got another font.
    const edits = useFontFile(api.project, was, r);
    if (edits.length && api.send(edits)) api.say(`${r.file.split('/').pop()} is in the project${uses > 1 ? `, for ${uses} texts` : ''}`);
  };
  return <span className="of-font"><FileField label={label} value={value} kinds={FILES} none="the usual one" other="Name of a font of this PC" onChange={v => put(v ?? '')} />
    {only && <span className="font-note" role="status">Only on this PC. On another one the text looks different.{side?.font ? <Act off={busy} onClick={() => void bring()}>{busy ? 'Copying…' : 'Copy into the project'}</Act> : ' Import the font file.'}</span>}
    {only && no?.of === was.name && <span className="problem error" role="alert">{no.why}</span>}</span>;
}
