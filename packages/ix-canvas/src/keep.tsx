// *Keep in the Library*: a block of this piece, for the next one. It says what goes with it, what stays here, and what a person should put right first. It forbids nothing.
import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { BLOCK_SHELVES, NEEDS, PATCH_SHELF } from '@artlux/ix-contracts';
import type { BlockCard, BlockShelf, Id, Need, Project, Value } from '@artlux/ix-contracts';
import { isTaken, keepBlock, splitUse, usesOf } from '@artlux/ix-project';
import { useApi, useStore } from './api.ts';
import { Bt } from './fields.tsx';
import { BlocksContext, NEEDED, useViews } from './library.tsx';
import { graphAt, own, partOf } from './model.ts';

/** What its inputs have now, as the example of *Try*: never a file of the piece. */
function exampleOf(p: Project, use: string, was: BlockCard['example']): BlockCard['example'] {
  const part = partOf(p, use)!, at = usesOf(p, use)[0], node = at && own(graphAt(p, at.graph)?.nodes, at.node), out: Record<string, Value> = {};
  for (const pin of part.inputs) {
    const now = own(node?.in, pin.name), old = was?.[pin.name], file = pin.kind === 'content' || pin.kind === 'picture';
    const v = file ? old : now && 'value' in now ? now.value : old;
    if (v !== undefined && v !== null && !(typeof v === 'string' && (v === '' || v.includes('assets/')))) out[pin.name] = v;
  }
  return Object.keys(out).length ? out : undefined;
}
export function KeepDialog({ project }: { project: Project }) {
  const use = useStore(useApi().now, n => n.keep ?? null);
  return use && partOf(project, use) ? <Keeping key={use} project={project} use={use} /> : null;
}
function Keeping({ project, use }: { project: Project; use: string }) {
  const api = useApi(), side = useContext(BlocksContext), views = useViews(), part = partOf(project, use)!, sheet = part.sheet ?? {}, [as, id] = splitUse(use) as ['block' | 'puck', Id], box = useRef<HTMLFormElement>(null), hosts = views.filter(v => v.canWrite && !v.away);
  const [name, setName] = useState(part.name), [about, setAbout] = useState(sheet.about ?? ''), [shelf, setShelf] = useState<BlockShelf>(sheet.shelf ?? (as === 'puck' ? 'Controls' : 'Tell')), [needs, setNeeds] = useState<Need[]>(sheet.needs ?? []), [to, setTo] = useState(() => (hosts.find(v => v.id === part.from?.library) ?? hosts[0])?.id ?? ''), [fresh, setFresh] = useState(false), [busy, setBusy] = useState(false), [no, setNo] = useState(''), [over, setOver] = useState(0);
  const close = () => api.now.set({ keep: null }), view = hosts.find(v => v.id === to), held = part.from?.library === to ? view?.blocks.find(b => b.card.id === part.from!.block) : undefined, old = held?.card, was = fresh ? undefined : old;
  // Somebody kept a newer one, or another one, since this copy was taken: what they did would be gone.
  const newer = !!was && was.version > part.from!.version, other = !!was && !newer && !isTaken(part.from!, held!), stop = (newer || other) && over !== was!.version;
  const made = useMemo(() => keepBlock(project, use, { name: name.trim() || part.name, about: about.trim(), shelf, needs, example: exampleOf(project, use, was?.example ?? undefined), ...(was && { was }), taken: view?.blocks.map(b => b.card.id) ?? [], library: to }, api.pins), [project, use, name, about, shelf, needs, was, to, view, api]);
  useEffect(() => { const before = document.activeElement; box.current?.querySelector<HTMLInputElement>('input')?.select(); return () => { if (before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true }); }; }, []);
  // The button that was pressed is not there any more: the keys stay in the dialog.
  useEffect(() => { if (!box.current?.contains(document.activeElement)) box.current?.focus({ preventScroll: true }); }, [stop]);
  // The folder may be gone while the dialog is open.
  useEffect(() => { if (!view && hosts[0]) setTo(hosts[0].id); }, [view, hosts]);
  // A click beside is a no, as for every question. Not once something is written: it would be gone. Then Escape and the buttons, and the keys stay here.
  const beside = (e: React.PointerEvent) => { if (name === part.name && about === (sheet.about ?? '')) return close(); e.preventDefault(); e.stopPropagation(); box.current?.focus({ preventScroll: true }); };
  const twin = !was && view?.blocks.some(b => b.card.name === name.trim());
  const keep = async () => {
    if (busy || stop || !side || !view || 'reason' in made) return;
    setBusy(true); setNo('');
    const r = await side.keep(to, made.block, was?.version ?? null).catch(() => ({ ok: false as const, why: 'It could not be written' }));
    setBusy(false);
    if (!r.ok) return setNo(r.why);
    // Now it is one of that library: the copy here knows it, in one step.
    if (partOf(api.project, use)) api.send([{ do: 'setSheet', as, id, sheet: made.block.card.sheet }, { do: 'setOrigin', as, id, from: made.origin! }]);
    api.say(`${made.block.card.name} is in the Library, under ${view.name}`); close();
  };
  return <><div className="away dim" onPointerDown={beside} /><form ref={box} tabIndex={-1} className="keeper" role="dialog" aria-modal aria-label="Keep in the Library" onSubmit={e => { e.preventDefault(); void keep(); }}
    onKeyDown={e => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); close(); } if (e.key === 'Tab') { const l = [...box.current!.querySelectorAll<HTMLElement>('input, textarea, select, button')].filter(x => !(x as HTMLButtonElement).disabled), end = e.shiftKey ? l[0] : l.at(-1); if (document.activeElement === end) { e.preventDefault(); (e.shiftKey ? l.at(-1) : l[0])?.focus(); } } }}>
    <h3>Keep in the Library</h3>
    <label><span>Name</span><input value={name} maxLength={60} spellCheck={false} onChange={e => setName(e.currentTarget.value)} /></label>
    <label><span>In a sentence</span><textarea value={about} rows={2} maxLength={240} placeholder="What does one see?" onChange={e => setAbout(e.currentTarget.value)} /></label>
    <label><span>Shelf</span><select value={shelf} onChange={e => setShelf(e.currentTarget.value as BlockShelf)}>{[...BLOCK_SHELVES, PATCH_SHELF].map(s => <option key={s} value={s}>{s === PATCH_SHELF ? 'Patches, for the inside of blocks' : s}</option>)}</select></label>
    <div className="field"><span>It needs</span><div className="needs">{NEEDS.map(n => <button key={n} type="button" className={`chip ${needs.includes(n) ? 'on' : ''}`} aria-pressed={needs.includes(n)} onClick={() => setNeeds(needs.includes(n) ? needs.filter(x => x !== n) : NEEDS.filter(x => x === n || needs.includes(x)))}>{NEEDED[n]}</button>)}</div></div>
    <label><span>Where</span>{hosts.length ? <select value={to} onChange={e => setTo(e.currentTarget.value)}>{hosts.map(v => <option key={v.id} value={v.id}>{v.kind === 'mine' ? 'Mine, on this PC' : v.name}</option>)}</select> : <em>No library can be written now</em>}</label>
    {old && <label><span>As</span><select value={fresh ? 'new' : 'next'} onChange={e => setFresh(e.currentTarget.value === 'new')}><option value="next">version {old.version + 1} of {old.name}</option><option value="new">a new block</option></select></label>}
    {'reason' in made ? <p className="lack">{made.reason}</p> : <ul>{made.missing.map(l => <li key={l} className="lack">{l}</li>)}{twin && <li className="lack">There is already a {name.trim()} there: this will be a second one</li>}{made.lines.map(l => <li key={l}>{l}</li>)}</ul>}
    {(newer || other) && <div className="newer"><p className="lack" role="alert">{newer ? `Version ${was!.version} is in the Library${was!.by ? `, from ${was!.by}` : ''}. You began from version ${part.from!.version}.` : `The ${was!.name} in the Library is another one now${was!.by ? `, from ${was!.by}` : ''}.`}{!stop && ` Yours will be version ${was!.version + 1}: what is new in theirs is not in it.`}</p>
      {stop && <p className="buttons">{newer && <Bt onClick={() => api.now.set({ keep: null, update: use })}>Update first</Bt>}<Bt onClick={() => setFresh(true)}>Keep as a new block</Bt><Bt onClick={() => setOver(was!.version)}>Keep over it…</Bt></p>}</div>}
    {no && <p className="lack" role="alert">{no}</p>}
    <p className="buttons"><span className="sp" /><Bt onClick={close}>Cancel</Bt><button type="submit" className="bt go-on" disabled={busy || stop || !view || 'reason' in made}>{busy ? 'Keeping…' : newer || other ? 'Keep over it' : 'Keep'}</button></p></form></>;
}
