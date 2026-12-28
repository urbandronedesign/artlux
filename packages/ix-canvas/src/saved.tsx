// The mappings that are kept by name: to go back to one, and to take one to another project. One button below the screens, and one dialog for all of it.
import { useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { Edit, Id, Project, SavedMapping } from '@artlux/ix-contracts';
import { applyEdits, mappingFreeId, mappingNow, mappingWith, keepMapping, mappingWould, pairScreens, withoutLine } from '@artlux/ix-project';
import { useApi } from './api.ts';
import { Bt } from './fields.tsx';
import { own } from './model.ts';
import { OutputsContext } from './picture.ts';

const many = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
const day = (at: string) => { const d = new Date(at); return Number.isNaN(+d) ? '' : d.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); };
const about = (m: SavedMapping) => { const l = Object.values(m.screens), n = l.reduce((k, s) => k + (s.pieces?.filter(p => p.part || p.input !== undefined).length ?? 0), 0); return [day(m.at), many(l.length, 'screen'), ...n ? [many(n, 'slice')] : []].filter(Boolean).join(' · '); };
const list = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);
/** By name, as one reads. */
const inOrder = (p: Project) => Object.values(p.mappings ?? {}).sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }) || (a.id < b.id ? -1 : 1));

export function SavedMappings({ project }: { project: Project }) {
  const [open, setOpen] = useState<'list' | 'save' | null>(null), now = mappingNow(project), any = !!project.mappings || !!project.mappingsUnread, has = Object.values(project.room.outputs).some(o => o.kind === 'screen');
  return <div className="kept">
    {any ? <><small>Saved mapping</small><Bt title={`${now ? `"${project.mappings![now.id]!.name}" is in use${now.changed ? ', changed since' : ''}. ` : ''}Saved mappings: go back to one, save another, export and import`} onClick={() => setOpen('list')}>{now ? project.mappings![now.id]!.name : 'Choose…'}</Bt>{now?.changed && <small>changed since</small>}</>
      : <Bt off={!has} title="Keep how all screens lie now, with a name" onClick={() => setOpen('save')}>Save mapping…</Bt>}
    {open && <SavedDialog project={project} first={open} onClose={() => setOpen(null)} />}
  </div>;
}

function SavedDialog({ project, first, onClose }: { project: Project; first: 'list' | 'save'; onClose: () => void }) {
  const api = useApi(), side = useContext(OutputsContext), box = useRef<HTMLDialogElement>(null), now = mappingNow(project), all = inOrder(project), dark = Object.entries(project.mappingsUnread ?? {});
  const [at, setAt] = useState<'list' | 'save' | 'use' | 'rename'>(first), [picked, setPicked] = useState<Id | undefined>(now?.id ?? all[0]?.id ?? dark[0]?.[0]), [name, setName] = useState(''), [on, setOn] = useState<Record<Id, Id>>({}), [why, setWhy] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { const e = box.current!; e.showModal(); return () => e.close(); }, []);
  // What was pressed may be gone: the keys go on with what counts now.
  useEffect(() => { setWhy(''); const e = box.current!; (e.querySelector<HTMLElement>('input[type=text]') ?? e.querySelector<HTMLElement>('[aria-selected=true]') ?? e).focus(); if (at === 'save' || at === 'rename') e.querySelector<HTMLInputElement>('input[type=text]')?.select(); }, [at]);
  const saved = own(project.mappings ?? {}, picked ?? ''), broken = picked !== undefined && !saved ? own(project.mappingsUnread ?? {}, picked) : undefined, /** Its text was never read, so nobody can write it again. */ huge = !!broken && /is too large to be a mapping/.test(broken.why);
  const send = (edits: Edit[], says: string) => { const no = api.write(edits); if (no !== null) { setWhy(no); return false; } api.say(says); return true; };
  const keep = (called: string, into?: SavedMapping) => {
    const id = into?.id ?? mappingFreeId(project, called), k = keepMapping(project, { id, name: called, at: new Date().toISOString() }, into);
    if (k && send([{ do: 'setMapping', id, mapping: k.mapping }, { do: 'useMapping', id, on: Object.fromEntries(Object.entries(project.room.outputs).filter(([, o]) => o.kind === 'screen').map(([x]) => [x, x])) }], `"${called}" is saved${kept(k.stay)}`)) { setPicked(id); return true; }
    return false;
  };
  /** Screens that are only in the old one. They go with *Remove*, and never by themselves. */
  const kept = (l: string[]) => (l.length ? `. ${list(l)} ${l.length > 1 ? 'are' : 'is'} not in this room, and ${l.length > 1 ? 'stay' : 'stays'} in it` : ''), stays = (m: SavedMapping) => keepMapping(project, { id: m.id, name: m.name, at: '' }, m)?.stay ?? [];
  const bring = async () => {
    setBusy(true); setWhy('');
    const r = await side!.mappings!.in().catch(() => ({ ok: false as const, reason: 'It could not be read' })); setBusy(false);
    if (!r.ok) { setWhy(r.reason); return; }
    // The project may be another one by now, with a mapping of this name.
    const p = api.project, id = mappingFreeId(p, r.mapping.name); let called = r.mapping.name; for (let n = 2; mappingWith(p, called); n++) called = `${r.mapping.name.slice(0, 74)} ${n}`;
    if (send([{ do: 'setMapping', id, mapping: { ...r.mapping, id, name: called } }], `"${called}" is imported. Choose Use to put it on the screens`)) setPicked(id);
  };
  const give = async () => { if (!saved) return; setBusy(true); setWhy(''); const r = await side!.mappings!.out(saved).catch(() => ({ ok: false as const, reason: 'It could not be written' })); setBusy(false); if (r.ok) { const l = withoutLine(saved); if (l.length) setWhy(`"${saved.name}" is exported, but without the calibration file of ${list(l)}: save the project, then export again.`); else api.say(`"${saved.name}" is exported`); } else setWhy(r.reason); };
  const clean = name.replace(/\s+/g, ' ').trim(), twin = clean ? mappingWith(project, clean) : undefined, begin = (to: 'save' | 'rename') => { setName(to === 'rename' ? saved!.name : ''); setAt(to); };
  const use = () => { if (!saved) return; setOn(pairScreens(saved, project.room.outputs)); setAt('use'); };
  const body: Record<typeof at, () => ReactNode> = {
    list: () => <>
      <h2>Saved mappings</h2>
      {all.length + dark.length ? <ul role="listbox" aria-label="Saved mappings" onKeyDown={e => { const d = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0, ids = [...all.map(m => m.id), ...dark.map(([id]) => id)], next = ids[ids.indexOf(picked ?? '') + d]; if (d && next !== undefined) { e.preventDefault(); setPicked(next); (e.currentTarget.children[ids.indexOf(next)] as HTMLElement).focus(); } if (e.key === 'Enter' && saved) { e.preventDefault(); use(); } }}>
        {all.map(m => <li key={m.id} role="option" tabIndex={m.id === picked ? 0 : -1} aria-selected={m.id === picked} data-mapping={m.id} onClick={() => setPicked(m.id)} onDoubleClick={() => { setPicked(m.id); use(); }}><b>{m.name}</b>{now?.id === m.id && <em>{now.changed ? 'Changed since' : 'In use'}</em>}<small>{about(m)}{now?.id === m.id && now.without.length > 0 && ` · without ${list(now.without)}`}</small></li>)}
        {dark.map(([id]) => <li key={id} role="option" tabIndex={id === picked ? 0 : -1} aria-selected={id === picked} data-mapping={id} onClick={() => setPicked(id)}><b>{id}</b><em className="lack">Cannot be read</em></li>)}
      </ul> : <p>None yet. Save how the screens lie now, for example for each place the piece goes to.</p>}
      {broken && <p>{broken.why}. The file stays as it is.{huge && ' If you remove it and save, that cannot be undone.'}</p>}
      {(saved || broken) && <div className="acts">
        {saved && <Bt off={busy} onClick={use}>{now?.id === saved.id && now.changed ? 'Go back to it…' : 'Use…'}</Bt>}
        {saved && now?.id === saved.id && (now.changed || now.without.length > 0) && <Bt off={busy} title={`"${saved.name}" becomes how the screens lie now${kept(stays(saved))}`} onClick={() => keep(saved.name, saved)}>Save the changes</Bt>}
        {saved && <Bt off={busy} onClick={() => begin('rename')}>Rename…</Bt>}{saved && side?.mappings && <Bt off={busy} title="One file, for another project or another PC" onClick={() => void give()}>Export…</Bt>}
        <Bt off={busy} onClick={() => { const id = picked!, next = all.filter(m => m.id !== id); if (send([{ do: 'removeMapping', id }], `"${saved?.name ?? id}" is removed. ${huge ? 'After the next save Undo cannot bring it back: it is too large to be kept' : 'Undo brings it back'}`)) setPicked((next[Math.min(all.findIndex(m => m.id === id), next.length - 1)] ?? next[0])?.id); }}>Remove</Bt></div>}
      {why && <p className="lack" role="alert">{why}</p>}
      <footer><Bt off={busy} onClick={() => begin('save')}>Save mapping…</Bt>{side?.mappings && <Bt off={busy} onClick={() => void bring()}>Import…</Bt>}<span /><Bt onClick={onClose}>Close</Bt></footer></>,
    save: () => <form onSubmit={e => { e.preventDefault(); if (clean && keep(clean, twin)) onClose(); }}>
      <h2>Save mapping</h2>
      <input type="text" value={name} maxLength={80} spellCheck={false} aria-label="Its name" placeholder="A name, such as Museum" onChange={e => setName(e.currentTarget.value)} />
      <p>It keeps how every screen lies: corners, curve, slices, masks, soft edges, colour and calibration file. Not the display, and not what is shown.</p>
      {twin && <p className="lack">There is already "{twin.name}". It will be replaced{kept(stays(twin))}.</p>}{why && <p className="lack" role="alert">{why}</p>}
      <footer>{first === 'save' && side?.mappings && !project.mappings && <Bt off={busy} onClick={() => { setAt('list'); void bring(); }}>Import…</Bt>}<span /><Bt onClick={() => (first === 'save' ? onClose() : setAt('list'))}>Cancel</Bt><button type="submit" className="bt go-on" disabled={!clean}>{twin ? 'Replace' : 'Save'}</button></footer></form>,
    rename: () => <form onSubmit={e => { e.preventDefault(); if (!saved || !clean || (twin && twin.id !== saved.id)) return; if (clean === saved.name || send([{ do: 'setMapping', id: saved.id, mapping: { ...saved, name: clean } }], `It is called "${clean}" now`)) setAt('list'); }}>
      <h2>Rename</h2>
      <input type="text" value={name} maxLength={80} spellCheck={false} aria-label="Its name" onChange={e => setName(e.currentTarget.value)} />
      {twin && twin.id !== picked && <p className="lack">There is already "{twin.name}".</p>}{why && <p className="lack" role="alert">{why}</p>}
      <footer><span /><Bt onClick={() => setAt('list')}>Cancel</Bt><button type="submit" className="bt go-on" disabled={!clean || (!!twin && twin.id !== picked)}>Rename</button></footer></form>,
    use: () => {
      if (!saved) return null;
      const edit: Edit = { do: 'useMapping', id: saved.id, on }, r = applyEdits(project, [edit], api.pins), w = mappingWould(project, r.ok ? r.project : project, saved, on), here = Object.entries(project.room.outputs).filter(([, o]) => o.kind === 'screen'), none = !Object.keys(on).length, quiet = w.rows.every(x => x.on !== null && !x.says.length);
      return <>
        <h2>Use "{saved.name}"</h2>
        <table><tbody>{w.rows.map(x => <tr key={x.from} data-from={x.from}><th>{x.name}</th><td><select aria-label={`${x.name}: on which screen`} value={x.on ?? ''} onChange={e => { const { [x.from]: _, ...rest } = on, to = e.currentTarget.value; setOn(to ? { ...Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== to)), [x.from]: to } : rest); }}><option value="">Leave out</option>{here.map(([id, o]) => <option key={id} value={id}>{o.name}</option>)}</select></td>
          <td>{x.on === null ? <span className="lack">{here.some(([, o]) => o.name === x.name) ? 'left out' : 'no screen of this name here'}</span> : x.says.length ? x.says.join(', ') : 'no change'}</td></tr>)}</tbody></table>
        {w.stay.length > 0 && <p>{list(w.stay)} {w.stay.length === 1 ? 'stays as it is' : 'stay as they are'}: not in this mapping.</p>}
        {w.lost.length > 0 && <p className="lack">{w.lost.length === 1 ? 'This wire goes, because its input is no more' : 'These wires go, because their inputs are no more'}: {list(w.lost)}.</p>}
        {w.empty.length > 0 && <p className="lack">Without a picture until you wire {w.empty.length === 1 ? 'it' : 'them'}: {list(w.empty)}.</p>}
        {none && <p className="lack">Choose a screen for at least one.</p>}{!r.ok && !none && <p className="lack">{r.reason}</p>}{why && <p className="lack" role="alert">{why}</p>}
        <footer><span>{quiet ? 'The screens lie like this already.' : 'One undo brings all of it back.'}</span><Bt onClick={() => setAt('list')}>Back</Bt><button type="button" className="bt go-on" disabled={!r.ok} onClick={() => { if (send([edit], [`"${saved.name}" is in use`, ...w.lost.length ? [`${many(w.lost.length, 'wire')} gone: ${list(w.lost)}`] : []].join('. '))) onClose(); }}>Use</button></footer></>;
    },
  };
  return <dialog ref={box} className="saved-maps" aria-label="Saved mappings" tabIndex={-1} onCancel={e => { e.preventDefault(); if (at === 'list' || first === at) onClose(); else setAt('list'); }} onKeyDown={e => e.stopPropagation()} onPointerDown={e => { e.stopPropagation(); if (e.target !== box.current || busy) return; /* A name that is written stays: then Escape and the buttons close. */ if ((at === 'save' && name !== '') || (at === 'rename' && name !== saved?.name)) { e.preventDefault(); box.current.focus(); } else onClose(); }}><div>{body[at]()}</div></dialog>;
}
