// The Projectors list and the selected projector's card, in the 3D context. Placing is the Calibrator's work, so Show
// does not register these (contexts/index.tsx); it only draws the machines.
//
// Reads useEditorPick and writes through useEditorActions, and holds no three: both panels may sit in a window.

import React, { useMemo, useState, useSyncExternalStore } from 'react';
import { Eye, EyeOff, Library, Pencil, PersonStanding, Plus, Projector as ProjectorIcon, Search, Trash2, X } from 'lucide-react';
import { useEditorActions, useEditorPick } from '../../state/EditorStore';
import { Button, Field, Select } from '../../components/ui';
import { NumInput } from '../../components/ui/NumberField';
import { Tooltip } from '../../components/ui/Tooltip';
import { VectorField } from '../../components/ui/VectorField';
import { help } from '../../services/helpBus';
import { LIGHT, allModels } from '../../services/projectorRig';
import { forget, useMyProjectors } from '../../services/myProjectors';
import { wrapState } from '../../services/pictureFit';
import { searchProjectors } from '../../services/projectorSearch';
import { modelProblems, resolveProjector, shiftFromSheet, shiftLimits, widthAt, zoomFor, focusOf } from '@artlux/projection';
import type { PlacedProjector, ProjectorLensSpec, ProjectorModelSpec, RigPerson } from '../../../../shared/protocol';

const numCls = 'num w-20 bg-surface-0 border border-line-1 rounded-sm px-1.5 py-1 text-right text-fg-1 focus:border-accent';
const txtCls = 'flex-1 min-w-0 bg-surface-0 border border-line-1 rounded-sm px-1.5 py-1 text-fg-1 focus:border-accent';
const r2 = (v: number) => +v.toFixed(2);

const Num: React.FC<{ label: string; value: number; step?: number; min?: number; title?: string; children?: React.ReactNode; onChange: (v: number) => void }> = ({ label, value, step = 1, min, title, children, onChange }) => (
  <div className="flex items-center justify-between gap-2 text-mini" title={title}>
    <span className="text-fg-2">{label}{children && <span className="text-fg-3"> {children}</span>}</span>
    <NumInput value={value} step={step} min={min} onChange={onChange} commit="blur" className={numCls} />
  </div>
);

/** Text that reaches the document when the field is left, not at every key. */
const Text: React.FC<{ value: string; label: string; onCommit: (v: string) => void }> = ({ value, label, onCommit }) => (
  <input key={value} defaultValue={value} aria-label={label} className={txtCls}
    onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
    onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== value) onCommit(v); else e.target.value = value; }} />
);

const MINE = 'My projectors';
const byMaker = (list: ProjectorModelSpec[]): Array<[string, ProjectorModelSpec[]]> => {
  const m = new Map<string, ProjectorModelSpec[]>();
  for (const x of list) { const k = x.custom ? MINE : x.maker || 'Other'; m.set(k, [...(m.get(k) ?? []), x]); }
  return [...m].sort(([a], [b]) => (a === MINE ? -1 : b === MINE ? 1 : a.localeCompare(b)));
};

// The library is open or not for the header's + and the list under it: two components of one panel, so of one window.
let libraryOpen = false;
const librarySubs = new Set<() => void>();
const setLibrary = (on: boolean) => { libraryOpen = on; librarySubs.forEach((f) => f()); };
const useLibraryOpen = () => useSyncExternalStore((f) => { librarySubs.add(f); return () => { librarySubs.delete(f); }; }, () => libraryOpen);

const newModel = (): ProjectorModelSpec => ({ id: crypto.randomUUID(), maker: '', name: '', chip: [1920, 1200], custom: true, lenses: [newLens()] });
const ratios = (l: ProjectorLensSpec): string => (Math.abs(l.wide[0] - l.tele[0]) < 0.005 ? l.wide[0].toFixed(2) : `${l.wide[0].toFixed(2)}–${l.tele[0].toFixed(2)}`);

/** Every projector there is, with its lenses: find one by a few letters of its name, choose the lens, press the name. */
const ProjectorLibrary: React.FC<{ list: ProjectorModelSpec[]; selectedId?: string; verb: string; onPick: (m: ProjectorModelSpec, lensId: string) => void; onNew?: () => void; onClose: () => void }> = ({ list, selectedId, verb, onPick, onNew, onClose }) => {
  const [words, setWords] = useState(''), [light, setLight] = useState(0), [lenses, setLenses] = useState<Record<string, string>>({});
  const found = useMemo(() => searchProjectors(list, words, light), [list, words, light]);
  let maker = '';
  return (
    <div className="rounded border border-line-1 bg-surface-1 p-1.5 space-y-1.5 text-mini" role="dialog" aria-label="Projector library">
      <div className="flex items-center gap-1.5">
        <div className="flex-1 min-w-0 flex items-center gap-1.5 bg-surface-0 border border-line-1 rounded-sm px-1.5 focus-within:border-accent">
          <Search size={12} className="text-fg-3 shrink-0" />
          <input autoFocus value={words} onChange={(e) => setWords(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }} placeholder="Maker, model or lens" aria-label="Search the projector library"
            className="flex-1 min-w-0 bg-transparent py-1 text-fg-1 placeholder:text-fg-3 focus:outline-none" />
        </div>
        <button onClick={onClose} title="Close the library" aria-label="Close the library" className="text-fg-3 hover:text-fg-1"><X size={13} /></button>
      </div>
      <Num label="At least lm" value={light} step={1000} min={0} title="Hide projectors with less light than this" onChange={setLight} />
      <div className="max-h-72 overflow-y-auto -mx-0.5 px-0.5">
        {found.map((m) => {
          const group = m.custom ? MINE : m.maker, head = group !== maker; maker = group;
          const lens = m.lenses.find((l) => l.id === lenses[m.id]) ?? m.lenses[0];
          return (
            <React.Fragment key={m.id}>
              {head && <div className="text-fg-3 text-micro uppercase tracking-wider pt-1.5 pb-0.5">{group}</div>}
              <div className={`rounded-sm px-1 py-1 ${m.id === selectedId ? 'bg-accent/15' : ''}`}>
                <button className="w-full flex items-baseline gap-1.5 text-left" title={`${verb}: ${m.maker} ${m.name}`} onClick={() => onPick(m, lens.id)}>
                  <span className="text-fg-1 truncate flex-1">{m.name}</span>
                  <span className="num text-fg-3 text-micro shrink-0">{m.lumens ? `${m.lumens.toLocaleString('en')} lm · ` : ''}{m.chip[0]}×{m.chip[1]}</span>
                </button>
                <select value={lens.id} aria-label={`Lens for ${m.name}`} onChange={(e) => setLenses((x) => ({ ...x, [m.id]: e.target.value }))}
                  className="w-full bg-surface-0 border border-line-1 rounded-sm px-1 py-0.5 text-micro text-fg-2 focus:border-accent focus:outline-none">
                  {m.lenses.map((l) => <option key={l.id} value={l.id}>{l.name} · throw {ratios(l)} · shift up {Math.round(l.shiftV[1] * 100)} %</option>)}
                </select>
              </div>
            </React.Fragment>
          );
        })}
        {!found.length && <div className="text-fg-3 px-1 py-2">No projector like this in the library. Try fewer letters{onNew ? ', or type it from its spec sheet.' : '.'}</div>}
      </div>
      <div className="flex items-center justify-between text-fg-3">
        <span>{found.length} of {list.length}</span>
        {onNew && <button onClick={onNew} title="Type a projector from its spec sheet" className="inline-flex items-center gap-1 text-fg-2 hover:text-fg-1"><Plus size={11} /> New model</button>}
      </div>
    </div>
  );
};

/** Flat on a screen, or following a model: what "Fit the pictures" is about to do. */
const FitPictures: React.FC = () => {
  const { projectorRig, scene3D, surfaces, projectorOutputs } = useEditorPick('projectorRig', 'scene3D', 'surfaces', 'projectorOutputs'), a = useEditorActions();
  const now = useMemo(() => wrapState(projectorRig), [projectorRig]);
  const models = (scene3D.models ?? []).filter((m) => (m.kind ?? 'mesh') === 'mesh' && !m.vpWorld);
  // The whole picture, not the part that one projector plays.
  const pictures = surfaces.filter((s) => s.content?.type !== 'SLICE'), cut = surfaces.find((s) => s.content?.type === 'SLICE' && projectorOutputs.some((o) => o.surfaceId === s.id))?.content?.sliceOf;
  const [model, setModel] = useState<string | null>(null), [picture, setPicture] = useState<string | null>(null);
  const on = models.find((m) => m.id === (model ?? now?.modelId)), shown = pictures.find((s) => s.id === (picture ?? now?.surfaceId)) ?? pictures.find((s) => s.id === (on?.surfaceId ?? cut)) ?? pictures[0];
  const sel = 'w-32 shrink-0 bg-surface-0 border border-line-1 rounded-sm px-1 py-1 text-fg-1 focus:border-accent focus:outline-none';
  return (
    <>
      {models.length > 0 && (
        <label className="flex items-center justify-between gap-2 text-mini" title="Flat screens: each projector gets its part of a flat picture. A model: each shows what the model wears, as seen from where it stands">
          <span className="text-fg-2">Pictures on</span>
          <select value={on?.id ?? ''} onChange={(e) => setModel(e.target.value)} className={sel}>
            <option value="">Flat screens</option>
            {models.map((m) => <option key={m.id} value={m.id}>{m.name ?? m.id}</option>)}
          </select>
        </label>
      )}
      {on && (
        <label className="flex items-center justify-between gap-2 text-mini" title="The surface that the model wears through its own UV map">
          <span className="text-fg-2">Picture</span>
          <select value={shown?.id ?? ''} onChange={(e) => setPicture(e.target.value)} className={sel}>{pictures.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
        </label>
      )}
      <Tooltip id="scene3d.fit-pictures">
        <Button size="sm" className="w-full" disabled={!!on && !shown} onClick={() => a.fitPictures(on && shown ? { modelId: on.id, surfaceId: shown.id } : undefined)} {...help('scene3d.fit-pictures')}>Fit the pictures</Button>
      </Tooltip>
      {now && <p className="text-micro text-fg-3">Planned on the model, for the simulation only: a real output plays it after its calibration.</p>}
      {!!now?.moved.length && <p className="text-micro text-warn" role="status">Moved since the pictures were fitted: {now.moved.join(', ')}. Press again.</p>}
    </>
  );
};

export const ProjectorsPanel: React.FC = () => {
  const { projectorRig, selectedProjectorId } = useEditorPick('projectorRig', 'selectedProjectorId');
  const a = useEditorActions();
  const open = useLibraryOpen(), mine = useMyProjectors(), list = useMemo(() => allModels(projectorRig, mine), [projectorRig, mine]);
  const [draft, setDraft] = useState<ProjectorModelSpec | null>(null);
  return (
    <div className="p-1 space-y-0.5">
      {open && !draft && <ProjectorLibrary list={list} verb="Place in the scene" onClose={() => setLibrary(false)} onNew={() => setDraft(newModel())} onPick={(m, lensId) => { a.addProjector(m.id, lensId); setLibrary(false); }} />}
      {open && draft && <div className="rounded border border-line-1 bg-surface-1 p-1.5"><ModelForm draft={draft} onCancel={() => setDraft(null)} onSave={(m) => { a.addProjector(undefined, undefined, m); setDraft(null); setLibrary(false); }} /></div>}
      {projectorRig.projectors.length === 0 && !open && (
        <button onClick={() => setLibrary(true)} className="w-full flex items-center gap-1.5 text-left text-fg-2 px-2 py-1 text-mini"><Library size={12} /> Place a projector from the library</button>
      )}
      {projectorRig.projectors.map((p) => {
        const r = resolveProjector(projectorRig.models, p);
        return (
          <div key={p.id} role="button" tabIndex={0} onClick={() => a.selectProjector(p.id)}
            onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); a.selectProjector(p.id); } }}
            className={`flex items-center gap-1.5 px-2 py-1 rounded cursor-pointer text-mini group ${selectedProjectorId === p.id ? 'bg-accent/15 text-accent' : 'text-fg-2 hover:bg-surface-3'}`}>
            <ProjectorIcon size={12} className="shrink-0" />
            <span className="flex-1 truncate">{p.name}</span>
            <span className={`truncate text-micro ${r ? 'text-fg-3' : 'text-danger'}`}>{r ? r.model.name : 'model missing'}</span>
            <button onClick={(e) => { e.stopPropagation(); a.updateProjector(p.id, { visible: !p.visible }); }} title={p.visible ? 'Hide' : 'Show'} className="text-fg-3 hover:text-fg-1">
              {p.visible ? <Eye size={12} /> : <EyeOff size={12} />}
            </button>
            <button onClick={(e) => { e.stopPropagation(); a.removeProjector(p.id); }} title="Remove" className="text-fg-3 hover:text-danger opacity-0 group-hover:opacity-100 focus:opacity-100"><Trash2 size={11} /></button>
          </div>
        );
      })}
      {projectorRig.people?.map((q) => (
        <div key={q.id} role="button" tabIndex={0} onClick={() => a.selectProjector(q.id)}
          onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); a.selectProjector(q.id); } }}
          className={`flex items-center gap-1.5 px-2 py-1 rounded cursor-pointer text-mini group ${selectedProjectorId === q.id ? 'bg-accent/15 text-accent' : 'text-fg-2 hover:bg-surface-3'}`}>
          <PersonStanding size={12} className="shrink-0" />
          <span className="flex-1 truncate">{q.name}</span>
          <button onClick={(e) => { e.stopPropagation(); a.removeProjector(q.id); }} title="Remove" className="text-fg-3 hover:text-danger opacity-0 group-hover:opacity-100 focus:opacity-100"><Trash2 size={11} /></button>
        </div>
      ))}
      {projectorRig.projectors.length > 0 && (
        <div className="px-2 pt-2 space-y-1.5">
          <FitPictures />
          <Num label="Surfaces reflect %" value={Math.round((projectorRig.light ?? LIGHT).reflectance * 100)} step={5} min={1} title="Share of the light the walls send back: about 80 for matt white paint, 50 for light grey, 5 for black cloth. Used for cd/m²"
            onChange={(v) => a.rigLight({ reflectance: v / 100 })} />
          <Num label="Light in the room lux" value={(projectorRig.light ?? LIGHT).ambient} step={5} min={0} title="What falls on the walls with every projector off: 0 to 5 in a dark hall, about 300 in a lit office. Used for contrast"
            onChange={(ambient) => a.rigLight({ ambient })} />
        </div>
      )}
    </div>
  );
};

export const ProjectorsHeaderActions: React.FC = () => {
  const a = useEditorActions(), open = useLibraryOpen();
  return (
    <>
    <Tooltip id="scene3d.add-person">
      <button onClick={() => a.addPerson()} title="Add a person" aria-label="Add a person" className="text-fg-2 hover:text-fg-1 mr-1.5" {...help('scene3d.add-person')}><PersonStanding size={14} /></button>
    </Tooltip>
    <Tooltip id="scene3d.add-projector">
      <button onClick={() => setLibrary(!open)} title="Add a projector from the library" aria-expanded={open} className={open ? 'text-accent' : 'text-fg-2 hover:text-fg-1'} {...help('scene3d.add-projector')}><Plus size={14} /></button>
    </Tooltip>
    </>
  );
};

export const ProjectorPanel: React.FC = () => {
  const { projectorRig, selectedProjectorId, projectorOutputs, surfaces } = useEditorPick('projectorRig', 'selectedProjectorId', 'projectorOutputs', 'surfaces');
  const a = useEditorActions();
  const mine = useMyProjectors();
  // Keyed by the projector it was opened on, so selecting another one never leaves this form over it.
  const [form, setForm] = useState<{ for: string; draft: ProjectorModelSpec } | null>(null);
  const [library, setLib] = useState<string | null>(null);
  const p = projectorRig.projectors.find((x) => x.id === selectedProjectorId);
  const person = projectorRig.people?.find((x) => x.id === selectedProjectorId);
  if (person) return <PersonCard q={person} set={(patch) => a.updatePerson(person.id, patch)} />;
  if (!p) return null;
  const r = resolveProjector(projectorRig.models, p);
  const set = (patch: Partial<PlacedProjector>) => a.updateProjector(p.id, patch);

  if (form?.for === p.id) {
    return <ModelForm draft={form.draft} onForget={mine.some((m) => m.id === form.draft.id) ? () => { void forget(form.draft.id); setForm(null); } : undefined} onCancel={() => setForm(null)} onSave={(m) => { a.saveProjectorModel(m, p.id); setForm(null); }} />;
  }
  // Editing a shipped model makes a copy: the maker's numbers stay what the maker printed.
  const edit = () => r && setForm({ for: p.id, draft: r.model.custom ? structuredClone(r.model) : { ...structuredClone(r.model), id: crypto.randomUUID(), name: `${r.model.name} (edited)`, custom: true } });
  const create = () => { setLib(null); setForm({ for: p.id, draft: newModel() }); };

  return (
    <div className="space-y-2 text-mini">
      <Field label="Name" labelWidth="w-16"><Text label="Projector name" value={p.name} onCommit={(name) => set({ name })} /></Field>
      <Field label="Model" labelWidth="w-16">
        <Select value={p.modelId} aria-label="Projector model" className="min-w-0" onChange={(e) => set({ modelId: e.target.value })}>
          {!r && <option value={p.modelId}>(missing)</option>}
          {byMaker(allModels(projectorRig, mine)).map(([maker, list]) => (
            <optgroup key={maker} label={maker}>{list.map((m) => <option key={m.id} value={m.id}>{m.name}{m.lumens ? ` · ${Math.round(m.lumens / 100) / 10}k lm` : ''}</option>)}</optgroup>
          ))}
        </Select>
        <button onClick={() => setLib(library === p.id ? null : p.id)} title="Search the library" aria-label="Search the library" className={library === p.id ? 'text-accent' : 'text-fg-3 hover:text-fg-1'}><Search size={12} /></button>
        {r && <button onClick={edit} title="Edit these specs" aria-label="Edit these specs" className="text-fg-3 hover:text-fg-1"><Pencil size={12} /></button>}
        <button onClick={create} title="New projector model" aria-label="New projector model" className="text-fg-3 hover:text-fg-1"><Plus size={13} /></button>
      </Field>
      {library === p.id && <ProjectorLibrary list={allModels(projectorRig, mine)} selectedId={p.modelId} verb="Use" onClose={() => setLib(null)} onNew={create} onPick={(m, lensId) => { set({ modelId: m.id, lensId }); setLib(null); }} />}
      {r && <Optics p={p} model={r.model} lens={r.lens} set={set} />}
      <Field label="Output" labelWidth="w-16">
        <Select value={p.outputId ?? ''} aria-label="Output this projector plays" className="min-w-0" onChange={(e) => set({ outputId: e.target.value || undefined })}>
          <option value="">Not linked</option>
          {/* Undo takes back a surface and not its output, which redo needs again: such an output plays nothing and is not offered. */}
          {projectorOutputs.filter((o) => surfaces.some((s) => s.id === o.surfaceId)).map((o) => <option key={o.surfaceId} value={o.surfaceId}>{o.name || surfaces.find((s) => s.id === o.surfaceId)?.name || o.surfaceId}</option>)}
        </Select>
      </Field>
      <Field label="Mount" labelWidth="w-16">
        <Select value={p.mount} aria-label="Mount" onChange={(e) => set({ mount: e.target.value as PlacedProjector['mount'] })}>
          <option value="table">Standing</option>
          <option value="ceiling">Hung upside down</option>
        </Select>
      </Field>
      <VectorField label="Position" unit="m" step={0.05} commit="blur" axes={(['x', 'y', 'z'] as const).map((k) => ({ key: k.toUpperCase(), value: +p.position[k].toFixed(3), onChange: (v) => set({ position: { ...p.position, [k]: v } }) }))} />
      <VectorField label="Rotation" unit="°" step={1} commit="blur" axes={(['x', 'y', 'z'] as const).map((k) => ({ key: k.toUpperCase(), value: r2(p.rotation[k]), onChange: (v) => set({ rotation: { ...p.rotation, [k]: v } }) }))} />
      <p className="text-fg-3 text-micro">The position is the front of the machine, at the lens. To calibrate, open Calibrate, choose Manual, and start from this projector in the Lens step.</p>
    </div>
  );
};

const PersonCard: React.FC<{ q: RigPerson; set: (patch: Partial<RigPerson>) => void }> = ({ q, set }) => (
  <div className="space-y-2 text-mini">
    <Field label="Name" labelWidth="w-16"><Text label="Person's name" value={q.name} onCommit={(name) => set({ name })} /></Field>
    <Num label="Height m" value={r2(q.height)} step={0.05} min={0.5} onChange={(height) => set({ height })} />
    <VectorField label="Position" unit="m" step={0.1} commit="blur" axes={(['x', 'y', 'z'] as const).map((k) => ({ key: k.toUpperCase(), value: +q.position[k].toFixed(3), onChange: (v) => set({ position: { ...q.position, [k]: v } }) }))} />
    <p className="text-fg-3 text-micro">Stands in the projectors' light and throws a shadow. Move them with the gizmo to find where a visitor hides the picture.</p>
  </div>
);

const Optics: React.FC<{ p: PlacedProjector; model: ProjectorModelSpec; lens: ProjectorLensSpec; set: (patch: Partial<PlacedProjector>) => void }> = ({ p, model, lens, set }) => {
  const width = widthAt(lens, p.zoom, p.throwDist), widest = widthAt(lens, 0, p.throwDist), smallest = widthAt(lens, 1, p.throwDist);
  const lim = shiftLimits(lens, p.mount), pc = (v: number) => Math.round(v * 100);
  const fixed = widest - smallest < 0.001, sharp = focusOf(model, lens, p), m = (v: number) => (v === Infinity ? 'infinity' : `${Math.max(0, v).toFixed(1)} m`);
  return (
    <>
      <Field label="Lens" labelWidth="w-16">
        <Select value={lens.id} aria-label="Lens" className="min-w-0" onChange={(e) => set({ lensId: e.target.value })}>
          {model.lenses.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </Select>
      </Field>
      <Num label="Distance m" value={r2(p.throwDist)} step={0.1} min={0.1} title="From the front of the projector to the screen. Measured on the venue each time the projector moves and its picture lands on something."
        onChange={(throwDist) => set({ throwDist })} />
      <Num label="Picture width m" value={r2(width)} step={0.05} min={0} title="Sets the zoom for this width at this distance"
        onChange={(w) => set({ zoom: zoomFor(lens, p.throwDist, w) ?? (w > width ? 0 : 1) })}>{fixed ? 'fixed lens' : `${r2(smallest)} to ${r2(widest)}`}</Num>
      <Num label="Zoom %" value={r2(p.zoom * 100)} min={0} title="0 = widest picture, 100 = smallest" onChange={(z) => set({ zoom: z / 100 })} />
      <Num label="Shift up %" value={+(p.shift[1] * 100).toFixed(1)} title="Share of the full picture height; negative moves the picture down" onChange={(v) => set({ shift: [p.shift[0], v / 100] })}>{pc(lim.v[0])} to {pc(lim.v[1])}</Num>
      <Num label="Shift right %" value={+(p.shift[0] * 100).toFixed(1)} title="Share of the full picture width, as the projector looks; negative moves the picture left" onChange={(v) => set({ shift: [v / 100, p.shift[1]] })}>{pc(lim.h[0])} to {pc(lim.h[1])}</Num>
      <Num label="Focus m" value={r2(p.focus ?? p.throwDist)} step={0.1} min={0.1} title="From the front of the projector to where its picture is sharp. Type the distance to the screen to follow the screen again."
        onChange={(v) => set({ focus: Math.abs(v - p.throwDist) < 0.005 ? undefined : v })}>{p.focus == null ? 'at the screen' : ''}</Num>
      <p className="text-fg-3 text-micro">{sharp ? `Sharp to the pixel from ${m(sharp.near)} to ${m(sharp.far)}.` : 'The maker does not print this lens\'s F-number, so its blur is not shown. Add it with the pencil if you know it.'}</p>
      <div className="text-fg-2">Picture: <span className="num text-fg-1">{r2(width)} × {r2(width * model.chip[1] / model.chip[0])} m</span>
        <span className="text-fg-3"> · {model.chip[0]}×{model.chip[1]}{model.lumens ? ` · ${model.lumens.toLocaleString('en')} lm` : ''}</span>
      </div>
      {lens.ratioOnly && <p className="text-fg-3 text-micro">The maker gives only a throw ratio for this lens, so the size can be a few percent off.</p>}
    </>
  );
};

// ── A projector typed from its spec sheet ───────────────────────────────────────────────────
const newLens = (): ProjectorLensSpec => ({ id: crypto.randomUUID(), name: 'Standard lens', wide: [1.5, 0], tele: [2, 0], shiftV: [-0.5, 0.5], shiftH: [-0.2, 0.2] });

const ModelForm: React.FC<{ draft: ProjectorModelSpec; onForget?: () => void; onSave: (m: ProjectorModelSpec) => void; onCancel: () => void }> = ({ draft, onForget, onSave, onCancel }) => {
  const [m, setM] = useState(draft);
  // Makers count lens shift in two ways; the operator says which one their sheet uses, and only the display changes.
  const [basis, setBasis] = useState<'full' | 'half'>('full');
  const problems = modelProblems(m);
  const patch = (q: Partial<ProjectorModelSpec>) => setM((x) => ({ ...x, ...q }));
  const lens = (id: string, q: Partial<ProjectorLensSpec>) => setM((x) => ({ ...x, lenses: x.lenses.map((l) => (l.id === id ? { ...l, ...q } : l)) }));
  const size = m.size ?? [0.5, 0.2, 0.5];
  const at = m.lensAt ?? [0, size[1] / 2];
  const one = shiftFromSheet(1, basis);
  const shown = (v: number) => +(v / one).toFixed(1);
  const text = (label: string, value: string, on: (v: string) => void) => (
    <Field label={label} labelWidth="w-16"><input value={value} aria-label={label} onChange={(e) => on(e.target.value)} className={txtCls} /></Field>
  );
  return (
    <div className="space-y-2 text-mini">
      <p className="text-fg-3">From the maker's spec sheet. Saved in this project and on this machine, for the next one.</p>
      {text('Maker', m.maker, (maker) => patch({ maker }))}
      {text('Model', m.name, (name) => patch({ name }))}
      <VectorField label="Resolution" step={1} axes={[{ key: 'W', value: m.chip[0], onChange: (v) => patch({ chip: [Math.round(v), m.chip[1]] }) }, { key: 'H', value: m.chip[1], onChange: (v) => patch({ chip: [m.chip[0], Math.round(v)] }) }]} />
      <Num label="Chip size in" value={m.chipInch ?? 0} step={0.01} min={0} title="The chip's diagonal in inches, as printed (for example 0.67). Needed for focus; 0 = not known" onChange={(v) => patch({ chipInch: v || undefined })} />
      <Num label="Light lm" value={m.lumens ?? 0} step={500} min={0} onChange={(v) => patch({ lumens: v || undefined })} />
      <VectorField label="Body" unit="m" step={0.01} min={0.01} axes={['W', 'H', 'D'].map((key, i) => ({ key, title: ['Width', 'Height', 'Depth'][i], value: size[i], onChange: (v: number) => patch({ size: size.map((s, j) => (j === i ? v : s)) as [number, number, number] }) }))} />
      <VectorField label="Lens at" unit="m" step={0.01} axes={[
        { key: '→', title: 'Right of the middle of the body, as the projector looks; negative = left', value: at[0], onChange: (v) => patch({ lensAt: [v, at[1]] }) },
        { key: '↑', title: 'Above the underside of the body', value: at[1], onChange: (v) => patch({ lensAt: [at[0], v] }) },
      ]} />
      <Field label="Shift" labelWidth="w-16">
        <Select value={basis} aria-label="How the sheet counts lens shift" className="min-w-0" onChange={(e) => setBasis(e.target.value as 'full' | 'half')}>
          <option value="full">100 % = a whole picture</option>
          <option value="half">100 % = half a picture</option>
        </Select>
      </Field>
      {m.lenses.map((l) => (
        <div key={l.id} className="space-y-1.5 border-t border-line-1 pt-2">
          <div className="flex items-center gap-1.5">
            <input value={l.name} aria-label="Lens name" onChange={(e) => lens(l.id, { name: e.target.value })} className={txtCls} />
            {m.lenses.length > 1 && <button onClick={() => patch({ lenses: m.lenses.filter((x) => x.id !== l.id) })} title="Remove this lens" aria-label="Remove this lens" className="text-fg-3 hover:text-danger"><Trash2 size={12} /></button>}
          </div>
          <VectorField label="Throw ratio" step={0.01} axes={[
            { key: '↓', title: 'Shortest: the widest picture', value: +l.wide[0].toFixed(4), onChange: (v) => lens(l.id, { wide: [v, l.wide[1]] }) },
            { key: '↑', title: 'Longest: the smallest picture (the same number for a fixed lens)', value: +l.tele[0].toFixed(4), onChange: (v) => lens(l.id, { tele: [v, l.tele[1]] }) },
          ]} />
          <VectorField label="Offset" unit="m" step={0.01} axes={[
            { key: '↓', title: 'Only if the sheet prints: distance = ratio × width + offset. Otherwise 0.', value: l.wide[1], onChange: (v) => lens(l.id, { wide: [l.wide[0], v] }) },
            { key: '↑', title: 'The same, for the longest throw', value: l.tele[1], onChange: (v) => lens(l.id, { tele: [l.tele[0], v] }) },
          ]} />
          <VectorField label="F-number" step={0.1} min={0} axes={[
            { key: '↓', title: 'At the shortest throw, as printed. Needed for focus; 0 = not known', value: l.fNumber?.[0] ?? 0, onChange: (v) => lens(l.id, { fNumber: v > 0 ? [v, l.fNumber?.[1] ?? v] : undefined }) },
            { key: '↑', title: 'At the longest throw', value: l.fNumber?.[1] ?? 0, onChange: (v) => lens(l.id, { fNumber: v > 0 ? [l.fNumber?.[0] ?? v, v] : undefined }) },
          ]} />
          <VectorField label="Shift V" unit="%" step={1} axes={[
            { key: '↓', title: 'Most the picture moves down', value: shown(0 - l.shiftV[0]), onChange: (v) => lens(l.id, { shiftV: [0 - v * one, l.shiftV[1]] }) },
            { key: '↑', title: 'Most the picture moves up', value: shown(l.shiftV[1]), onChange: (v) => lens(l.id, { shiftV: [l.shiftV[0], v * one] }) },
          ]} />
          <VectorField label="Shift H" unit="%" step={1} axes={[
            { key: '←', title: 'Most the picture moves left', value: shown(0 - l.shiftH[0]), onChange: (v) => lens(l.id, { shiftH: [0 - v * one, l.shiftH[1]] }) },
            { key: '→', title: 'Most the picture moves right', value: shown(l.shiftH[1]), onChange: (v) => lens(l.id, { shiftH: [l.shiftH[0], v * one] }) },
          ]} />
        </div>
      ))}
      <Button size="sm" variant="ghost" onClick={() => patch({ lenses: [...m.lenses, newLens()] })}>Add a lens</Button>
      {problems.map((x) => <div key={x} className="text-danger">{x}</div>)}
      <div className="flex gap-1">
        <Button size="sm" className="flex-1" disabled={problems.length > 0} onClick={() => onSave(m)}>Save model</Button>
        <Button size="sm" variant="ghost" className="flex-1" onClick={onCancel}>Cancel</Button>
      </div>
      {onForget && <Button size="sm" variant="ghost" onClick={onForget} title="Projects that use it keep their copy">Remove from my projectors</Button>}
    </div>
  );
};
