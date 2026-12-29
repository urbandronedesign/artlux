// What Details says of a block: where it comes from, and what one can do with its copy. And the fields of its pins, inside.
import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { Id, LibraryBlock, Pin, PinKind, Project, Value } from '@artlux/ix-contracts';
import { makeOwn, printOf, putBack, statusOf, updateBlock, usesOf } from '@artlux/ix-project';
import type { Lost } from '@artlux/ix-project';
import { useApi, useStore } from './api.ts';
import { Act, Ask, Bt, Look, Num, Tick, Txt, ValueField } from './fields.tsx';
import { BlocksContext, useViews } from './library.tsx';
import { defaultFor, partOf } from './model.ts';

/** A change inside is a change for all that use it. Two that were taken from the Library are two. */
export function BlockOrigin({ project, path, trail, id, use }: { project: Project; path: string; trail: Id[]; id: Id; use: string }) {
  const api = useApi(), side = useContext(BlocksContext), views = useViews(), look = useContext(Look), part = partOf(project, use)!, from = part.from, status = useMemo(() => (from ? statusOf(project, use, views) : null), [project, use, views, from]), mine = useStore(api.view, v => v.mine?.[use]);
  const [asks, setAsks] = useState<null | 'update' | { back: LibraryBlock }>(null), view = views.find(v => v.id === from?.library), block = view?.blocks.find(b => b.card.id === from?.block), newer = status === 'update' || status === 'changed and update', changed = useMemo(() => !!from && printOf(part, project) !== from.print, [from, part, project]), uses = usesOf(project, use).length;
  // *Update first*, of the dialog that keeps.
  const wanted = useStore(api.now, n => n.update === use), box = useRef<HTMLElement>(null);
  useEffect(() => { if (!wanted) return; api.now.set({ update: null }); if (newer) { setAsks('update'); requestAnimationFrame(() => box.current?.scrollIntoView({ block: 'end' })); } }, [wanted, newer, api]);
  if (!side) return null;
  const own = () => { const r = makeOwn(api.project, path, id, api.pins); if (api.send('reason' in r ? r : r.edits)) { api.select({ is: 'nodes', path, trail, ids: [id] }); api.say('This one has a copy for itself now'); } };
  const back = async () => {
    const old = block && block.card.version === from!.version ? { ok: true as const, block } : side.old ? await side.old(from!.library, from!.block, from!.version) : { ok: false as const, why: `Version ${from!.version} is not in the Library any more` };
    if (old.ok) setAsks({ back: old.block }); else if (old.why) api.say(old.why);
  };
  const missing = block || !view ? '' : view.reading ? ' The Library is still being read.' : view.away ? ' Its folder cannot be reached now.' : view.broken.some(b => b.back?.block === from!.block) ? ' It is damaged in the Library.' : ' It is not in the Library any more.';
  const says = !from ? 'Made in this project.' : !view ? `Version ${from.version}, from a library that is not here now.` : `${view.kind === 'mine' ? 'Mine' : view.name}, version ${from.version}. ${changed ? 'Changed here.' : 'Not changed.'}${missing}`;
  return <section ref={box} className="origin"><h4>Where it comes from</h4><p>{says}{newer && <> <b className="new">Version {block!.card.version} is there{mine === block!.card.version ? ', you keep yours' : ''}.</b></>}</p>
    <p className="buttons">{newer && <Bt on={asks === 'update'} onClick={() => setAsks(asks === 'update' ? null : 'update')}>See what changes</Bt>}
      {changed && view && !look && <Act title="As it was when it was taken" onClick={() => void back()}>Put it back…</Act>}
      {uses > 1 && <Act title="A copy for this one alone: the others stay as they are" onClick={own}>Make it its own</Act>}
      <Act title="For your next pieces" onClick={() => api.now.set({ keep: use })}>Keep in the Library…</Act></p>
    {asks === 'update' && newer && <Change project={project} use={use} block={block!} library={from!.library} uses={uses} changed={changed} close={() => setAsks(null)} />}
    {asks && typeof asks === 'object' && <Back project={project} use={use} block={asks.back} library={from!.library} uses={uses} close={() => setAsks(null)} />}
  </section>;
}
const many = (n: number) => (n > 1 ? [`All ${n} that use it change`] : []);
/** The films stay where they still have a place; one that has none stands among what goes. */
const inside = (lost: readonly Lost[]) => (lost.some(l => /^The (file|sender|camera|microphone) /.test(l.text)) ? 'What you changed inside goes' : 'What you changed inside goes, except the files you chose there');
const Lines = ({ lost, notes, more }: { lost: readonly Lost[]; notes: readonly string[]; more: string[] }) => <ul className="changes">{more.map(t => <li key={t}>{t}</li>)}{notes.map(t => <li key={t} className="lack">{t}</li>)}{lost.map((l, i) => <li key={i} className="lack">Goes: {l.text}</li>)}</ul>;
function Change({ project, use, block, library, uses, changed, close }: { project: Project; use: string; block: LibraryBlock; library: string; uses: number; changed: boolean; close: () => void }) {
  const api = useApi(), r = useMemo(() => updateBlock(project, use, block, library, api.pins), [project, use, block, library, api]), part = partOf(project, use)!, main = (block.card.main.as === 'puck' ? block.patches.pucks : block.patches.blocks)[block.card.main.id]!;
  if ('reason' in r) return <p className="lack">{r.reason}</p>;
  const only = (a: Pin[], b: Pin[]) => a.filter(x => !b.some(y => y.name === x.name)).map(x => x.name), said = (l: string[], one: string, all: string) => (l.length ? [`${l.length === 1 ? one : all}: ${l.join(', ')}`] : []);
  const more = [...said(only(main.inputs, part.inputs), 'New input', 'New inputs'), ...said(only(part.inputs, main.inputs), 'Input that goes', 'Inputs that go'), ...said(only(main.outputs, part.outputs), 'New output', 'New outputs'), ...said(only(part.outputs, main.outputs), 'Output that goes', 'Outputs that go'), ...(changed ? [inside(r.lost)] : []), ...many(uses)];
  return <div className="sure"><p><b>{block.card.name}, version {block.card.version}</b></p><Lines lost={r.lost} notes={r.notes} more={[...(more.length + r.lost.length ? more : ['Only the inside is new']), ...(r.lost.length ? [] : ['Your wires and values stay'])]} />
    <p className="buttons"><Act onClick={() => { if (api.send(r.edits)) { close(); api.say(`${part.name} is version ${block.card.version} now`); } }}>Update</Act><Act onClick={() => { api.view.set({ mine: { ...api.view.get().mine, [use]: block.card.version } }); close(); }}>Keep mine</Act></p></div>;
}
function Back({ project, use, block, library, uses, close }: { project: Project; use: string; block: LibraryBlock; library: string; uses: number; close: () => void }) {
  const api = useApi(), r = useMemo(() => putBack(project, use, block, library, api.pins), [project, use, block, library, api]);
  if ('reason' in r) return <p className="lack">{r.reason}</p>;
  return <Ask label="Put it back?" className="sure" yes="Put it back" onYes={() => { if (api.send(r.edits)) api.say(`${partOf(project, use)!.name} is as it was`); close(); }} onNo={close}><p>As it was when you took it:</p><Lines lost={r.lost} notes={r.notes} more={[inside(r.lost), ...many(uses)]} /></Ask>;
}

/** The kinds that can have a first value. */
const VALUED: PinKind[] = ['number', 'switch', 'text', 'choice', 'colour', 'point'];
/** Another kind: the name and the words stay; a value and limits of the old kind mean nothing. */
export const ofKind = (p: Pin, kind: PinKind): Pin => ({ name: p.name, kind, ...(p.about !== undefined && { about: p.about }), ...(p.more && { more: true as const }), ...(p.group !== undefined && { group: p.group }) });
/** What a pin says about itself. */
export function PinFields({ pin, input, put }: { pin: Pin; input: boolean; put: (p: Pin, merge?: string) => void }) {
  /** Without what is not there any more: a field that is absent and one that is empty are two things in the file. */
  const set = (c: { [K in keyof Pin]?: Pin[K] | undefined }, merge?: string) => { const next = { ...pin, ...c } as Record<string, unknown>; for (const k of Object.keys(next)) if (next[k] === undefined) delete next[k]; put(next as unknown as Pin, merge); };
  const valued = input && VALUED.includes(pin.kind), number = pin.kind === 'number', lim = { ...(pin.min !== undefined && { min: pin.min }), ...(pin.max !== undefined && { max: pin.max }), ...(pin.unit !== undefined && { unit: pin.unit }) };
  /** The first value stays inside its limits. */
  const limit = (side: 'min' | 'max', text: string) => {
    if (text.trim() === '') return set({ [side]: undefined });
    const n = Number(text.replace(',', '.')); if (!Number.isFinite(n)) return;
    const next = { min: pin.min, max: pin.max, [side]: n }, v = typeof pin.value === 'number' ? Math.min(next.max ?? Infinity, Math.max(next.min ?? -Infinity, pin.value)) : pin.value;
    set({ [side]: n, ...(v !== undefined && { value: v }) });
  };
  const choices = (text: string) => { const l = [...new Set(text.split(',').map(s => s.trim()).filter(Boolean))]; set({ choices: l.length ? l : undefined, ...(l.length && typeof pin.value === 'string' && !l.includes(pin.value) && { value: l[0]! }) }); };
  return <div className="pin-more">
    <div className="row"><span className="k">In a sentence</span><Txt label={`What ${pin.name} does`} value={pin.about ?? ''} empty="what it changes" onDone={t => set({ about: t || undefined })} /></div>
    {valued && <div className="row"><span className="k">First value</span>{number ? <Num {...lim} label={`First value of ${pin.name}`} value={typeof pin.value === 'number' ? pin.value : 0} onChange={(v, m) => set({ value: v }, m)} /> : <ValueField kind={pin.kind} label={`First value of ${pin.name}`} value={(pin.value ?? defaultFor(pin.kind)) as Value} {...(pin.choices && { choices: pin.choices })} onChange={(v, m) => set({ value: v }, m)} />}</div>}
    {number && <><div className="row"><span className="k">From, to</span><span className="two"><Txt label={`Least ${pin.name}`} value={pin.min === undefined ? '' : String(pin.min)} empty="any" onDone={t => limit('min', t)} /><Txt label={`Most ${pin.name}`} value={pin.max === undefined ? '' : String(pin.max)} empty="any" onDone={t => limit('max', t)} /></span></div>
      <div className="row"><span className="k">Unit</span><Txt label={`Unit of ${pin.name}`} value={pin.unit ?? ''} empty="none" onDone={t => set({ unit: t || undefined })} /></div></>}
    {(pin.kind === 'text' || pin.kind === 'choice') && <div className="row"><span className="k">Choices</span><Txt label={`Choices of ${pin.name}`} value={pin.choices?.join(', ') ?? ''} empty="any text" onDone={choices} /></div>}
    {input && <Tick on={!!pin.more} onPut={on => set({ more: on ? true : undefined })}>Seldom used: under More</Tick>}
  </div>;
}
