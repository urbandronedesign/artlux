// The Projectors list and the selected projector's card, in the 3D context. Placing is the Calibrator's work, so Show
// does not register these (contexts/index.tsx); it only draws the machines.
//
// Reads useEditorPick and writes through useEditorActions, and holds no three: both panels may sit in a window.

import React, { useState } from 'react';
import { Eye, EyeOff, Pencil, Plus, Projector as ProjectorIcon, Trash2 } from 'lucide-react';
import { useEditorActions, useEditorPick } from '../../state/EditorStore';
import { Button, Field, Select } from '../../components/ui';
import { NumInput } from '../../components/ui/NumberField';
import { Tooltip } from '../../components/ui/Tooltip';
import { VectorField } from '../../components/ui/VectorField';
import { help } from '../../services/helpBus';
import { allModels } from '../../services/projectorRig';
import { forget, useMyProjectors } from '../../services/myProjectors';
import { modelProblems, resolveProjector, shiftFromSheet, shiftLimits, widthAt, zoomFor } from '../../../../shared/projectorOptics';
import type { PlacedProjector, ProjectorLensSpec, ProjectorModelSpec } from '../../../../shared/protocol';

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

export const ProjectorsPanel: React.FC = () => {
  const { projectorRig, selectedProjectorId } = useEditorPick('projectorRig', 'selectedProjectorId');
  const a = useEditorActions();
  return (
    <div className="p-1 space-y-0.5">
      {projectorRig.projectors.length === 0 && <div className="text-fg-3 italic px-2 py-1">No projectors: add one with +</div>}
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
    </div>
  );
};

export const ProjectorsHeaderActions: React.FC = () => {
  const a = useEditorActions();
  return (
    <Tooltip id="scene3d.add-projector">
      <button onClick={() => a.addProjector()} title="Add a projector" className="text-fg-2 hover:text-fg-1" {...help('scene3d.add-projector')}><Plus size={14} /></button>
    </Tooltip>
  );
};

export const ProjectorPanel: React.FC = () => {
  const { projectorRig, selectedProjectorId, projectorOutputs, surfaces } = useEditorPick('projectorRig', 'selectedProjectorId', 'projectorOutputs', 'surfaces');
  const a = useEditorActions();
  const mine = useMyProjectors();
  // Keyed by the projector it was opened on, so selecting another one never leaves this form over it.
  const [form, setForm] = useState<{ for: string; draft: ProjectorModelSpec } | null>(null);
  const p = projectorRig.projectors.find((x) => x.id === selectedProjectorId);
  if (!p) return null;
  const r = resolveProjector(projectorRig.models, p);
  const set = (patch: Partial<PlacedProjector>) => a.updateProjector(p.id, patch);

  if (form?.for === p.id) {
    return <ModelForm draft={form.draft} onForget={mine.some((m) => m.id === form.draft.id) ? () => { void forget(form.draft.id); setForm(null); } : undefined} onCancel={() => setForm(null)} onSave={(m) => { a.saveProjectorModel(m, p.id); setForm(null); }} />;
  }
  // Editing a shipped model makes a copy: the maker's numbers stay what the maker printed.
  const edit = () => r && setForm({ for: p.id, draft: r.model.custom ? structuredClone(r.model) : { ...structuredClone(r.model), id: crypto.randomUUID(), name: `${r.model.name} (edited)`, custom: true } });
  const create = () => setForm({ for: p.id, draft: { id: crypto.randomUUID(), maker: '', name: '', chip: [1920, 1200], custom: true, lenses: [newLens()] } });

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
        {r && <button onClick={edit} title="Edit these specs" aria-label="Edit these specs" className="text-fg-3 hover:text-fg-1"><Pencil size={12} /></button>}
        <button onClick={create} title="New projector model" aria-label="New projector model" className="text-fg-3 hover:text-fg-1"><Plus size={13} /></button>
      </Field>
      {r && <Optics p={p} model={r.model} lens={r.lens} set={set} />}
      <Field label="Output" labelWidth="w-16">
        <Select value={p.outputId ?? ''} aria-label="Output this projector plays" className="min-w-0" onChange={(e) => set({ outputId: e.target.value || undefined })}>
          <option value="">Not linked</option>
          {projectorOutputs.map((o) => <option key={o.surfaceId} value={o.surfaceId}>{o.name || surfaces.find((s) => s.id === o.surfaceId)?.name || o.surfaceId}</option>)}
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

const Optics: React.FC<{ p: PlacedProjector; model: ProjectorModelSpec; lens: ProjectorLensSpec; set: (patch: Partial<PlacedProjector>) => void }> = ({ p, model, lens, set }) => {
  const width = widthAt(lens, p.zoom, p.throwDist), widest = widthAt(lens, 0, p.throwDist), smallest = widthAt(lens, 1, p.throwDist);
  const lim = shiftLimits(lens, p.mount), pc = (v: number) => Math.round(v * 100);
  const fixed = widest - smallest < 0.001;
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
