import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { pointPick } from '../../services/pointPick';
import { Plus, Trash2, Eye, EyeOff, Box, Lightbulb, MonitorPlay, Radar, Pencil, Camera, Move, Sparkles, Link2 } from 'lucide-react';
import { useBackdropGizmo, setBackdropGizmo } from '../../services/backdropGizmo';
import { applyPose, capturePose, viewLabel } from '../../services/view3d';
import { usePrompt } from '../../components/ui/feedback';
import { nextNumberedName } from '@artlux/sdk/renderer';
import { panelRegistry } from '../../host/registries';
import { PROGRAM_LAYER_ID } from '../../services/programLayer';
import { modelScaleXYZ, RENDER_DEFAULTS, ENV_MAP_DEFAULTS, isMeshModel, isSplatModel } from '../../../../shared/protocol';
import type { SceneModel, ScreenBinding, TrackedCamera, Scene3DRender, Scene3DEnvironmentMap, Scene3DBackdrop } from '../../../../shared/protocol';
import type { Surface, Timeline } from '../../types';
import { useEditorPick, useEditorActions } from '../../state/EditorStore';
import { Tooltip } from '../../components/ui/Tooltip';
import { help } from '../../services/helpBus';
import { Button, NumberField } from '../../components/ui';
import { VectorField } from '../../components/ui/VectorField';
import { ScanTools } from './scanTools';
import { NumInput } from '../../components/ui/NumberField';
import * as layout from '../../services/fixtureLayout';
import { isLight } from '../../services/fixtureKind';
// What these panels need of the 3D VIEW comes through seams (E5/W5h): the viewer camera
// (services/viewerView) and a model's named screens (services/modelScreenNames). The 3D view runs in the
// editor only; in a panel window both are the editor's, over the live channel.
import { captureViewProj } from '../../services/viewerView';
import { DEFAULT_BIAS_M } from '../../services/projectedDefaults';
import { isVpSource, vpSourceOf, VP_SOURCE_PREFIX } from '../../services/vpSource'; // three-free: this panel may detach
import { useDocSlice } from '../../state/docStore';
import { VpStageBadge } from '../../components/VpStageBadge';
import { useModelScreens, useFocusedScreen, focusScreen } from '../../services/modelScreenNames';

// The 3D venue workbench, as panels — Objects and Fixtures in the browser column, the selected
// model's transform and the scene lighting in the parameter column.
//
// These were `ScenePanel3D`, a 240px column floated inside the 3D viewport with a collapse rail of its
// own. It predated the shell: it had to float because there was nowhere to dock it. Now the `3d`
// context has real browser and parameter columns, so the floating column and its bespoke collapse
// chrome are gone — the shell's own section headers and panel toggles do that job.
//
// The numeric inputs below are BUFFERED (type freely, commit on Enter/blur) so a live controlled value
// can't reset the field mid-keystroke. Kept verbatim from ScenePanel3D.

const numCls = 'w-14 bg-surface-0 border border-line-1 rounded px-1 py-0.5 text-right text-fg-1 num text-mini focus:border-accent focus:outline-none';

// The menu action the LiDAR plugin's Trigger Zones panel declares. A STRING, deliberately: core owns
// no zone code and must not import the plugin — this is the same soft coupling the View menu uses, and
// the one place it appears in a parameter column (see SceneTrackingPanel).
const ZONE_EDITOR_ACTION = 'zone-editor';

// The 3D panel had its OWN numeric input and its own three-in-a-row until this was unified. Both are
// the ui kit's now — `commit="blur"` keeps this panel's feel exactly as it was (the text is held
// until you leave the field; Enter commits, Escape abandons), while the guard, the clamp and the
// Infinity case come from one place. The old local copy admitted `1e400` as a position, because
// `!Number.isNaN` is true of Infinity.
const BLUR = 'blur' as const;

// `helpId` opts the row into the rich help system: the whole row is the hover target (its <div> is a
// real host element, which is what Tooltip clones + refs), and help() spreads the hint props onto it.
const NumRow: React.FC<{ label: string; value: number; step?: number; helpId?: string; onChange: (v: number) => void }> = ({ label, value, step = 1, helpId, onChange }) => {
  const row = (
    <div className="flex items-center justify-between gap-2 text-mini" {...(helpId ? help(helpId) : {})}>
      <span className="text-fg-2">{label}</span>
      <NumInput value={value} step={step} onChange={onChange} commit={BLUR} className={numCls} />
    </div>
  );
  return helpId ? <Tooltip id={helpId}>{row}</Tooltip> : row;
};

// `helpId` (see NumRow) makes the whole <label> the hover target for the rich help tooltip.
const Toggle: React.FC<{ label: string; checked: boolean; helpId?: string; onChange: (v: boolean) => void }> = ({ label, checked, helpId, onChange }) => {
  const el = (
    <label className="flex items-center justify-between gap-2 text-mini cursor-pointer select-none" {...(helpId ? help(helpId) : {})}>
      <span className="text-fg-2">{label}</span>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="bg-surface-0 border-line-2 rounded text-accent focus:ring-0" />
    </label>
  );
  return helpId ? <Tooltip id={helpId}>{el}</Tooltip> : el;
};

const rowCls = (active: boolean) =>
  `flex items-center gap-1.5 px-2 py-1 rounded cursor-pointer text-mini group ${active ? 'bg-accent/15 text-accent' : 'text-fg-2 hover:bg-surface-3'}`;

// ── Objects ─────────────────────────────────────────────────────────────────────────────────
export const ModelsPanel: React.FC = () => {
  const { scene3D, selectedModelId } = useEditorPick('scene3D', 'selectedModelId');
  const a = useEditorActions();
  const models = scene3D.models ?? [];
  return (
    <div className="p-1 space-y-0.5">
      {models.length === 0 && <div className="text-fg-3 italic px-2 py-1">No objects — add a GLB or screen</div>}
      {models.map((m) => (
        <React.Fragment key={m.id}>
        <div
          role="button" tabIndex={0} className={rowCls(selectedModelId === m.id)}
          onClick={() => { a.selectModel(m.id); focusScreen(m.id, null); }}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); a.selectModel(m.id); } }}
        >
          {m.kind === 'plane' ? <MonitorPlay size={12} className="shrink-0" /> : isSplatModel(m) ? <Sparkles size={12} className="shrink-0" /> : <Box size={12} className="shrink-0" />}
          <span className="flex-1 truncate" title={m.path}>{m.name}</span>
          <Tooltip id="scene3d.model-visibility">
            <button onClick={(e) => { e.stopPropagation(); a.updateModel(m.id, { visible: !m.visible }); }} className="text-fg-3 hover:text-fg-1" title={m.visible ? 'Hide' : 'Show'} {...help('scene3d.model-visibility')}>
              {m.visible ? <Eye size={12} /> : <EyeOff size={12} />}
            </button>
          </Tooltip>
          <button onClick={(e) => { e.stopPropagation(); a.removeModel(m.id); }} className="text-fg-3 hover:text-danger opacity-0 group-hover:opacity-100" title="Remove"><Trash2 size={11} /></button>
        </div>
        {isMeshModel(m) && <ScreenRows modelId={m.id} />}
        </React.Fragment>
      ))}
    </div>
  );
};

// A model's named screens, indented under it. Selecting one selects the model (screens are locked to
// it, so the model's gizmo is the right one) and points the Model card at that screen's picker.
const ScreenRows: React.FC<{ modelId: string }> = ({ modelId }) => {
  const { selectedModelId } = useEditorPick('selectedModelId');
  const a = useEditorActions();
  const names = useModelScreens(modelId);
  const focused = useFocusedScreen();
  return (
    <>
      {names.map((name) => (
        <div
          key={name} role="button" tabIndex={0}
          className={`${rowCls(selectedModelId === modelId && focused?.modelId === modelId && focused.name === name)} pl-6`}
          onClick={() => { a.selectModel(modelId); focusScreen(modelId, name); }}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); a.selectModel(modelId); focusScreen(modelId, name); } }}
        >
          <MonitorPlay size={11} className="shrink-0" />
          <span className="flex-1 truncate">{name}</span>
        </div>
      ))}
    </>
  );
};

// Add-object buttons. The scene Save that sat here went with "one Save" (owner, 2026-11-23): it wrote
// the file only, which Ctrl+S / File ▸ Save already does — and they now store the 3D look as well.
export const ModelsHeaderActions: React.FC = () => {
  const a = useEditorActions();
  const prompt = usePrompt();
  // G9-1: a scan hosted for streaming — its URL (an ArtLux cache: the Scan card's "Save for streaming" makes one).
  const addUrl = async () => {
    const url = await prompt({ title: 'Add a scan from a URL', initial: 'https://', confirmLabel: 'Add' });
    if (!url || !/^https?:\/\/\S+$/i.test(url.trim())) return;
    await a.addScanUrl(url.trim());
  };
  return (
    <>
      <Tooltip id="scene3d.add-scan-url">
        <button onClick={() => { void addUrl(); }} title="Add a scan from a URL" className="text-fg-2 hover:text-fg-1" {...help('scene3d.add-scan-url')}><Link2 size={14} /></button>
      </Tooltip>
      <Tooltip id="scene3d.add-plane">
        <button onClick={a.addPlane} title="Add screen plane" className="text-fg-2 hover:text-fg-1" {...help('scene3d.add-plane')}><MonitorPlay size={14} /></button>
      </Tooltip>
      <Tooltip id="scene3d.add-model">
        <button onClick={a.addModel} title="Add GLB mesh" className="text-fg-2 hover:text-fg-1" {...help('scene3d.add-model')}><Plus size={14} /></button>
      </Tooltip>
    </>
  );
};

// ── Fixtures (read-only picker inside the 3D context) ───────────────────────────────────────
export const Scene3DFixturesPanel: React.FC = () => {
  const { fixtures, selectedFixtureId, selectedFixtureIds, selectedModelId } = useEditorPick('fixtures', 'selectedFixtureId', 'selectedFixtureIds', 'selectedModelId');
  const a = useEditorActions();
  // Anchor for shift-range selection, in list order.
  const anchor = React.useRef<string | null>(null);

  // This list used to select ONE fixture per click and highlight only the primary — so in the very
  // context where a rig is laid out, a multi-selection could be neither built nor seen, and the
  // transform gizmo had nothing to act on. Ctrl/⌘ toggles, Shift takes a range, exactly as the
  // Mapping browser already does.
  const onClick = (id: string, e: React.MouseEvent) => {
    if (e.shiftKey && anchor.current) {
      const order = fixtures.map((f) => f.id);
      const from = order.indexOf(anchor.current);
      const to = order.indexOf(id);
      if (from >= 0 && to >= 0) {
        const [lo, hi] = from <= to ? [from, to] : [to, from];
        a.selectFixtures(order.slice(lo, hi + 1));
        return;
      }
    }
    anchor.current = id;
    a.selectFixture(id, e.ctrlKey || e.metaKey);
  };

  return (
    <div className="p-1 space-y-0.5">
      {fixtures.length === 0 && <div className="text-fg-3 italic px-2 py-1">No fixtures</div>}
      {fixtures.map((f) => (
        <div
          key={f.id} role="button" tabIndex={0}
          // Highlight the whole selection, not just the primary — otherwise ten selected fixtures
          // look like one and the Arrange panel appears to be talking about nothing.
          className={rowCls(!selectedModelId && (selectedFixtureIds.includes(f.id) || selectedFixtureId === f.id))}
          onClick={(e) => onClick(f.id, e)}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); anchor.current = f.id; a.selectFixture(f.id, false); } }}
        >
          {/* By KIND, like the Mapping list. This panel predates the split and showed a lightbulb
              for LED tape too, which reads as "everything here is a light". */}
          {isLight(f)
            ? <Lightbulb size={12} className="shrink-0" />
            : <Box size={12} className="shrink-0" />}
          <span className="flex-1 truncate">{f.name}</span>
        </div>
      ))}
    </div>
  );
};

// ── Selected model transform ────────────────────────────────────────────────────────────────
// ── Fixture ▸ Arrange (multi-selection) ─────────────────────────────────────────────────────
// Rig-building for a SELECTION: align, even out, lay on a line or an arc, fan the aim. Hidden for a
// single fixture, because every one of these is meaningless with nothing to arrange relative to.
//
// Each action commits the whole selection at once, so it is ONE undo step — see
// services/fixtureLayout.ts for the maths and for why selection order is preserved.
export const FixtureArrangePanel: React.FC = () => {
  const { fixtures, selectedFixtureIds } = useEditorPick('fixtures', 'selectedFixtureIds');
  const a = useEditorActions();
  const [spacing, setSpacing] = useState(1);
  const [radius, setRadius] = useState(4);
  const [sweep, setSweep] = useState(180);
  const [fanAmount, setFanAmount] = useState(45);
  // The offset/turn amounts are RELATIVE, so they are held here and applied on a button rather than
  // written through as they are typed: a field that committed per keystroke would move the rig 2 m,
  // then 25 m, then 250 m on the way to typing "0.25".
  const [dx, setDx] = useState(0);
  const [dy, setDy] = useState(0);
  const [dz, setDz] = useState(0);
  const [turn, setTurn] = useState(15);

  // Selection ORDER, not list order — a spread runs along the order the operator picked.
  const selection = selectedFixtureIds
    .map((id) => fixtures.find((f) => f.id === id))
    .filter((f): f is NonNullable<typeof f> => !!f);

  if (selection.length < 2) {
    return <div className="text-mini text-fg-3">Select two or more fixtures to arrange them.</div>;
  }

  // RECORD FIRST, THEN COMMIT. The gizmo latches history on its first drag movement; these buttons
  // have no drag to latch on, so without this an arrange is invisible to undo — you lay twelve heads
  // on an arc, dislike it, press Ctrl+Z, and either nothing happens or the PREVIOUS edit disappears
  // instead. Verified against the running app: the group moved correctly and undo did nothing.
  const apply = (updates: layout.LayoutUpdate[]) => {
    if (!updates.length) return;
    a.recordHistory();
    a.commitFixtures(updates);
  };
  const Row: React.FC<{ children: React.ReactNode }> = ({ children }) => (
    <div className="flex items-center gap-1">{children}</div>
  );

  return (
    <>
      <div className="text-mini text-fg-3">{selection.length} fixtures, in selection order</div>

      {/* MOVE AND TURN BY AN EXACT AMOUNT — the typed twin of a gizmo drag, and the one thing a drag
          cannot do however finely it snaps: "250 mm that way, from wherever this is now". The whole
          selection keeps its shape; the turn orbits it about its own centre and turns each fixture
          with it, exactly as the gizmo's rotate does. */}
      <VectorField label="Move by" unit="m" step={0.05} axes={[
        { key: 'X', value: dx, onChange: setDx },
        { key: 'Y', value: dy, onChange: setDy },
        { key: 'Z', value: dz, onChange: setDz },
      ]} />
      <Row>
        <Button size="sm" variant="ghost" className="flex-1"
          onClick={() => apply(layout.offset(selection, { x: dx, y: dy, z: dz }))}>Apply offset</Button>
        <Button size="sm" variant="ghost" className="flex-1"
          onClick={() => apply(layout.offset(selection, { x: -dx, y: -dy, z: -dz }))}>Reverse</Button>
      </Row>

      <div className="text-mini text-fg-2 mt-1">Turn about the centre</div>
      <NumberField label="Angle °" value={turn} min={-360} max={360} step={5} onChange={setTurn} />
      <Row>
        {(['y', 'x', 'z'] as const).map((ax) => (
          <Button key={ax} size="sm" variant="ghost" className="flex-1"
            title={ax === 'y' ? 'Swing the selection round (about the vertical)' : `Tip it about world ${ax.toUpperCase()}`}
            onClick={() => apply(layout.orbit(selection, ax, turn))}>{ax.toUpperCase()}</Button>
        ))}
      </Row>

      <div className="text-mini text-fg-2 mt-1">Align</div>
      <Row>
        {(['x', 'y', 'z'] as const).map((ax) => (
          <Button key={ax} size="sm" variant="ghost" className="flex-1"
            onClick={() => apply(layout.align(selection, ax))}>{ax.toUpperCase()}</Button>
        ))}
      </Row>

      <div className="text-mini text-fg-2 mt-1">Distribute evenly</div>
      <Row>
        {(['x', 'y', 'z'] as const).map((ax) => (
          <Button key={ax} size="sm" variant="ghost" className="flex-1"
            onClick={() => apply(layout.distribute(selection, ax))}>{ax.toUpperCase()}</Button>
        ))}
      </Row>

      <div className="text-mini text-fg-2 mt-1">Lay on a line</div>
      <NumberField label="Spacing m" value={spacing} min={0.01} step={0.1} onChange={setSpacing} />
      <Row>
        {(['x', 'y', 'z'] as const).map((ax) => (
          <Button key={ax} size="sm" variant="ghost" className="flex-1"
            onClick={() => apply(layout.line(selection, ax, spacing))}>{ax.toUpperCase()}</Button>
        ))}
      </Row>

      <div className="text-mini text-fg-2 mt-1">Lay on an arc</div>
      <NumberField label="Radius m" value={radius} min={0.01} step={0.25} onChange={setRadius} />
      <NumberField label="Sweep °" value={sweep} min={1} max={360} step={5} onChange={setSweep} />
      <Row>
        <Button size="sm" variant="ghost" className="flex-1"
          onClick={() => apply(layout.arc(selection, radius, sweep, true))}>Arc + aim out</Button>
        <Button size="sm" variant="ghost" className="flex-1"
          onClick={() => apply(layout.arc(selection, radius, sweep, false))}>Arc only</Button>
      </Row>

      <div className="text-mini text-fg-2 mt-1">Fan the aim</div>
      <NumberField label="Spread °" value={fanAmount} min={-360} max={360} step={5} onChange={setFanAmount} />
      <Row>
        <Button size="sm" variant="ghost" className="flex-1"
          onClick={() => apply(layout.fan(selection, 'yaw', fanAmount))}>Yaw</Button>
        <Button size="sm" variant="ghost" className="flex-1"
          onClick={() => apply(layout.fan(selection, 'pitch', fanAmount))}>Pitch</Button>
        <Button size="sm" variant="ghost" className="flex-1"
          onClick={() => apply(layout.fan(selection, 'roll', fanAmount))}>Roll</Button>
      </Row>
    </>
  );
};

// The content choices every picker offers — the model's own and each named screen's. One list, so a
// source added to one picker cannot be missing from the other.
const ContentOptions: React.FC<{ surfaces: Surface[]; layers: Timeline['layers'] }> = ({ surfaces, layers }) => (
  <>
    <option value={PROGRAM_LAYER_ID}>★ Timeline (Program)</option>
    {surfaces.length > 0 && (
      <optgroup label="Surfaces">
        {surfaces.map((s) => <option key={s.id} value={`s:${s.id}`}>{s.name}</option>)}
      </optgroup>
    )}
    <optgroup label="Timeline layers">
      {layers.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
    </optgroup>
  </>
);

// NAMED SCREENS in the model's file (`screen…` in Blender — see Simulator3D/modelScreens.ts), each
// with its own content picker. The names come from the LOADED file, the bindings from the project, and
// the rows are their union: a binding whose name the file no longer has is kept and flagged rather
// than dropped, because the usual cause is a rename in Blender, and silently losing the operator's
// binding on a re-export is worse than one stale row they can clear.
const ModelScreensSection: React.FC<{ model: SceneModel }> = ({ model: m }) => {
  const { timeline, surfaces } = useEditorPick('timeline', 'surfaces');
  const a = useEditorActions();
  const found = useModelScreens(m.id);
  const focused = useFocusedScreen();
  const bound = m.screens ?? {};
  const rows = [...found, ...Object.keys(bound).filter((n) => !found.includes(n))];
  if (rows.length === 0) return null;
  const setBinding = (name: string, b: ScreenBinding | null) => {
    const next = { ...bound };
    if (b) next[name] = b; else delete next[name];
    a.updateModel(m.id, { screens: Object.keys(next).length ? next : undefined });
  };
  return (
    <div className="space-y-1">
      <div className="text-mini text-fg-2 mt-1">Screens</div>
      {rows.map((name) => {
        const b = bound[name];
        const missing = !found.includes(name);
        const active = focused?.modelId === m.id && focused.name === name;
        return (
          <div key={name} className={`flex items-center gap-1.5 text-mini rounded ${active ? 'ring-1 ring-accent' : ''}`}>
            <MonitorPlay size={12} className={`shrink-0 ${missing ? 'text-warn' : 'text-fg-3'}`} />
            <span className={`w-20 shrink-0 truncate ${missing ? 'text-warn' : 'text-fg-2'}`}
              title={missing ? `${name} — not found in the file (renamed or deleted in Blender?)` : name}>{name}</span>
            <Tooltip id="scene3d.screen-content">
              <select
                value={b?.layerId ?? (b?.surfaceId ? `s:${b.surfaceId}` : '')}
                onChange={(e) => {
                  const v = e.target.value;
                  setBinding(name, !v ? null : v.startsWith('s:') ? { surfaceId: v.slice(2) } : { layerId: v });
                }}
                className="flex-1 min-w-0 bg-surface-0 border border-line-1 rounded px-1.5 py-1 text-fg-1 text-micro focus:border-accent focus:outline-none"
                {...help('scene3d.screen-content')}
              >
                <option value="">— as the model —</option>
                <ContentOptions surfaces={surfaces} layers={timeline.layers} />
              </select>
            </Tooltip>
            {missing && (
              <button onClick={() => setBinding(name, null)} className="text-fg-3 hover:text-danger" title="Forget this screen's binding"><Trash2 size={11} /></button>
            )}
          </div>
        );
      })}
    </div>
  );
};

/** VP3-3: the outer-frustum source of a projected model — a surface, and where it is projected from. */
function UnderSourceRow({ model, surfaces, cameras, onChange }: {
  model: SceneModel; surfaces: { id: string; name: string }[]; cameras: TrackedCamera[];
  onChange: (u: SceneModel['uvProjUnder']) => void;
}): React.ReactElement {
  const u = model.uvProjUnder;
  const fromId = isVpSource(u?.from) ? u!.from!.slice(VP_SOURCE_PREFIX.length) : null;
  const sel = 'flex-1 min-w-0 bg-surface-0 border border-line-1 rounded px-1.5 py-1 text-fg-1 text-micro focus:border-accent focus:outline-none';
  return (
    <>
      <div className="flex items-center gap-1.5 text-mini">
        <span className="text-fg-2 shrink-0">Outside view</span>
        <Tooltip id="scene3d.model-uv-under">
          <select value={u?.surfaceId ?? ''} className={sel} {...help('scene3d.model-uv-under')}
            // Only the persisted half (surfaceId, from): view/eye are derived on the way out, never saved.
            onChange={(e) => onChange(e.target.value ? { surfaceId: e.target.value, ...(u?.from ? { from: u.from } : {}) } : undefined)}>
            <option value="">— black (none) —</option>
            {surfaces.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </Tooltip>
      </div>
      {u?.surfaceId && (
        <div className="flex items-center gap-1.5 text-mini">
          <span className="text-fg-2 shrink-0">Projected from</span>
          <select value={fromId ?? ''} className={sel}
            onChange={(e) => onChange({ surfaceId: u.surfaceId, ...(e.target.value ? { from: vpSourceOf(e.target.value) } : {}) })}>
            <option value="">Mesh UVs</option>
            {cameras.map((c) => <option key={c.id} value={c.id}>{c.name}{c.source.kind === 'fixed' ? ' (fixed)' : ''}</option>)}
            {fromId !== null && !cameras.some((c) => c.id === fromId) && <option value={fromId}>(missing camera)</option>}
          </select>
        </div>
      )}
    </>
  );
}

/** KC4 — a cut-out screen is a TALENT CARD: its height (the model's scale), facing the camera, the crop of its picture
 *  to the person, and "Stand here" — one click on the floor (a scan or a mesh) puts its feet there. */
const TalentCardSection: React.FC<{ m: SceneModel }> = ({ m }) => {
  const a = useEditorActions();
  const { scene3D } = useEditorPick('scene3D');
  const ask = useSyncExternalStore(pointPick.subscribe, pointPick.current);
  const picking = ask?.prompt === STAND_PROMPT;
  const [, sy] = modelScaleXYZ(m);
  const crop = m.cardCrop ?? [0, 0, 0, 0];
  const setCrop = (i: number, v: number) => {
    const c = [...crop] as [number, number, number, number];
    c[i] = Math.max(0, Math.min(0.45, v));
    a.updateModel(m.id, { cardCrop: c.some((x) => x > 0) ? c : undefined });
  };
  const stand = () => {
    if (picking) { pointPick.stop(); return; }
    // The floor is what the venue is: a scan when there is one (the truck's street), else a mesh.
    const want = (scene3D.models ?? []).some((x) => isSplatModel(x) && x.visible) ? 'splat' : 'mesh';
    pointPick.start({ want, prompt: STAND_PROMPT, onPick: (p) => a.updateModel(m.id, { position: { x: p.world[0], y: p.world[1], z: p.world[2] } }) });
  };
  const pct = (v: number) => Math.round(v * 100);
  return (
    <div className="space-y-1 pl-2 border-l border-line-1">
      <div className="text-micro text-fg-3">A talent card: it stands on its feet at the model's position.</div>
      <div className="flex items-center gap-1.5 text-mini">
        <span className="text-fg-2 w-16 shrink-0" {...help('scene3d.card-height')}>Height</span>
        <NumInput value={Number(sy.toFixed(3))} step={0.01} min={0.1} max={20}
          onChange={(v) => a.updateModel(m.id, { scale: v, scaleXYZ: undefined })} />
        <span className="text-fg-3">m</span>
      </div>
      <Toggle label="Face the camera" checked={m.cardFixed !== true} helpId="scene3d.card-face"
        onChange={(v) => a.updateModel(m.id, { cardFixed: v ? undefined : true })} />
      <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-mini" {...help('scene3d.card-crop')}>
        {(['Crop left', 'Crop right', 'Crop top', 'Crop bottom'] as const).map((lab, i) => (
          <label key={lab} className="flex items-center gap-1">
            <span className="text-fg-2 w-16 shrink-0">{lab}</span>
            <NumInput value={pct(crop[i])} step={1} min={0} max={45} onChange={(v) => setCrop(i, v / 100)} />
            <span className="text-fg-3">%</span>
          </label>
        ))}
      </div>
      <Button size="sm" onClick={stand} {...help('scene3d.card-stand')}>{picking ? 'Cancel — click the floor in the 3D view' : 'Stand here…'}</Button>
    </div>
  );
};
const STAND_PROMPT = 'Click the floor where the person stands';

export const ModelTransformPanel: React.FC = () => {
  const { scene3D, selectedModelId, timeline, modelNaturalSizes, surfaces, projectorOutputs } = useEditorPick('scene3D', 'selectedModelId', 'timeline', 'modelNaturalSizes', 'surfaces', 'projectorOutputs');
  const a = useEditorActions();
  const [fitMeters, setFitMeters] = useState(5);
  const m = (scene3D.models ?? []).find((x) => x.id === selectedModelId) ?? null;
  // Only a SOLVED projector can project — an output with no pose has no matrix to offer, and listing
  // it would read as "this does nothing".
  const projectors = (projectorOutputs ?? [])
    .filter((o) => o.calibration?.poseRms != null)
    .map((o) => ({ surfaceId: o.surfaceId, name: surfaces.find((s) => s.id === o.surfaceId)?.name ?? o.surfaceId }));
  // VP3-1: the project's tracked cameras (ProjectData.vp — a core type, read from the doc store; the VP plugin owns
  // only their behaviour). Any camera can project: with no pose yet it projects from its stage origin.
  const vpCameras = useDocSlice('vp').cameras;
  if (!m) return null;
  const [sx, sy, sz] = modelScaleXYZ(m);
  const followId = isVpSource(m.uvProjFrom) ? m.uvProjFrom.slice(VP_SOURCE_PREFIX.length) : null;
  return (
    <>
      <div className="text-micro font-bold uppercase tracking-wider text-fg-3 truncate">{m.name}</div>
      {/* UX3: a screen or world model a VP Stage lists says so. */}
      <VpStageBadge kind="model" id={m.id} />
      {/* VP3-2: the model belongs to the VIRTUAL WORLD (a Virtual camera surface renders it), not the physical venue. */}
      <Toggle label="Virtual world (VP)" checked={m.vpWorld === true} helpId="scene3d.model-vp-world"
        onChange={(v) => a.updateModel(m.id, { vpWorld: v || undefined })} />
      {m.vpWorld && <div className="text-micro text-fg-3">Shown here and by Virtual camera surfaces only — projectors leave it out.</div>}
      {/* KC2: a screen that uses its picture's transparency — a keyed person (Key ▸ Over ▸ Transparent) standing in the scene. */}
      {m.kind === 'plane' && <Toggle label="Cut out" checked={m.cutout === true} helpId="scene3d.model-cutout"
        onChange={(v) => a.updateModel(m.id, { cutout: v || undefined })} />}
      {m.kind === 'plane' && m.cutout && <TalentCardSection m={m} />}
      {/* G1-3: a scanned venue's own tools — level, crop, scale, align (scanTools.tsx). */}
      {isSplatModel(m) && <ScanTools model={m} />}
      {/* Timeline-layer texture: planes display it; meshes get it UV-mapped onto their GLB. This reads
          the BOUND timeline, not the global one — a model shows what the engine is PLAYING, which while
          authoring a scene is that scene's own document. */}
      {/* One picker, two binding kinds — a timeline layer OR a whole surface. A surface is what the
          operator actually routes to a projector, so binding the venue mesh to one is how "the show
          plays on the object" is expressed; it also covers every source type in a single path
          (video / image / camera / NDI / Spout / effect / a layer / the program composite). The two
          ids are mutually exclusive, so setting either clears the other. */}
      {/* G1-2: a splat capture (a scanned venue) is not textured by content — it is a photograph of the room. */}
      {!isSplatModel(m) && <div className="flex items-center gap-1.5 text-mini">
        <span className="text-fg-2 shrink-0">Content</span>
        <Tooltip id="scene3d.model-layer">
          <select
            value={m.surfaceId ? `s:${m.surfaceId}` : m.layerId ?? ''}
            onChange={(e) => {
              const v = e.target.value;
              if (v.startsWith('s:')) a.updateModel(m.id, { surfaceId: v.slice(2), layerId: undefined });
              else a.updateModel(m.id, { layerId: v || undefined, surfaceId: undefined });
            }}
            className="flex-1 bg-surface-0 border border-line-1 rounded px-1.5 py-1 text-fg-1 text-micro focus:border-accent focus:outline-none"
            {...help('scene3d.model-layer')}
          >
            <option value="">{m.kind === 'plane' ? '— no layer —' : '— GLB materials —'}</option>
            <ContentOptions surfaces={surfaces} layers={timeline.layers} />
          </select>
        </Tooltip>
        <Tooltip id="scene3d.model-program">
          <button
            // CLEARS surfaceId — the two ids are mutually exclusive (see the note above the select),
            // and this button used to set `layerId` while leaving `surfaceId` behind. That left the two
            // halves disagreeing in OPPOSITE directions: the select's value prefers `surfaceId`, so the
            // panel went on naming the surface, while ModelObject binds
            // `useSurfaceTexture(model.layerId ? undefined : model.surfaceId)` — layerId wins — so the
            // surface hook was inert and the mesh showed the program (or `#161616` for "no texture").
            // Picking a surface from the select afterwards then appeared to do nothing at all, because
            // the stale layerId still outranked it. The UI claimed one binding and the engine served
            // another; toggling TL off was the only way out, and nothing said so.
            onClick={() => a.updateModel(m.id, m.layerId === PROGRAM_LAYER_ID
              ? { layerId: undefined }
              : { layerId: PROGRAM_LAYER_ID, surfaceId: undefined })}
            title="Show the whole timeline (Program composite) on this screen"
            className={`shrink-0 px-1.5 py-1 rounded text-micro border ${m.layerId === PROGRAM_LAYER_ID ? 'bg-accent text-black border-transparent' : 'bg-surface-2 border-line-1 text-fg-2 hover:text-fg-1'}`}
            {...help('scene3d.model-program')}
          >TL</button>
        </Tooltip>
      </div>}
      {isMeshModel(m) && <ModelScreensSection model={m} />}
      {/* UV source for the layer texture — meshes only (planes own their full-frame UVs). 'Projected'
          bakes UVs through the CURRENT viewer camera (viewerCamera.ts), so it needs the 3D viewport
          mounted; picking it with no bake yet captures one immediately. The baked matrix survives a
          switch back to Mesh UVs, so present-vs-projected is a two-click A/B. */}
      {isMeshModel(m) && (m.layerId || m.surfaceId) && (
        <div className="flex items-center gap-1.5 text-mini">
          <span className="text-fg-2 shrink-0">UVs</span>
          <Tooltip id="scene3d.model-uvs">
            <select
              value={followId !== null ? `c:${followId}` : m.uvProjFrom ? `p:${m.uvProjFrom}` : m.uvMode === 'projected' ? 'projected' : 'authored'}
              onChange={(e) => {
                const v = e.target.value;
                if (v.startsWith('c:')) {
                  // VP3-1: LIVE from a TRACKED CAMERA — stored as `vp:<cameraId>` (never a surface id). The editor
                  // re-aims it from the camera's last pose; the native engine follows the tracker every frame.
                  a.updateModel(m.id, { uvMode: 'projected', uvProjFrom: vpSourceOf(v.slice(2)) });
                } else if (v.startsWith('p:')) {
                  // LIVE from a real projector: store only the SOURCE. The matrix is derived on every
                  // publish (resolveProjectedScene), so re-solving that projector or moving the mesh
                  // re-projects instead of leaving a stale bake behind.
                  a.updateModel(m.id, { uvMode: 'projected', uvProjFrom: v.slice(2) });
                } else if (v === 'projected') {
                  // Keep an existing bake rather than silently re-capturing from wherever the camera
                  // happens to be right now — the two-click A/B against Mesh UVs depends on the
                  // matrix surviving the round trip.
                  if (m.uvProjView?.length === 16) {
                    a.updateModel(m.id, { uvMode: 'projected', uvProjFrom: undefined });
                  } else {
                    void captureViewProj().then((cap) => { if (cap) a.updateModel(m.id, { uvMode: 'projected', uvProjView: cap.view, uvProjEye: cap.eye, uvProjFrom: undefined }); });
                  }
                } else {
                  a.updateModel(m.id, { uvMode: undefined, uvProjFrom: undefined });
                }
              }}
              className="flex-1 bg-surface-0 border border-line-1 rounded px-1.5 py-1 text-fg-1 text-micro focus:border-accent focus:outline-none"
              {...help('scene3d.model-uvs')}
            >
              <option value="authored">Mesh UVs</option>
              <option value="projected">Projected from view</option>
              {projectors.length > 0 && (
                <optgroup label="Projected from a projector">
                  {projectors.map((p) => <option key={p.surfaceId} value={`p:${p.surfaceId}`}>{p.name}</option>)}
                </optgroup>
              )}
              {(vpCameras.length > 0 || followId !== null) && (
                <optgroup label="Tracked camera">
                  {vpCameras.map((c) => <option key={c.id} value={`c:${c.id}`}>{c.name}</option>)}
                  {/* A camera deleted since: say so rather than show a select pointing at nothing. */}
                  {followId !== null && !vpCameras.some((c) => c.id === followId) && <option value={`c:${followId}`}>(missing camera)</option>}
                </optgroup>
              )}
            </select>
          </Tooltip>
          <Tooltip id="scene3d.model-uv-bake">
            <button
              // Captures the eye as well as the matrix: the back-face test and the occlusion bias
              // both need to know where the projector IS, and a bake used to store only the matrix.
              onClick={() => { void captureViewProj().then((cap) => { if (cap) a.updateModel(m.id, { uvMode: 'projected', uvProjView: cap.view, uvProjEye: cap.eye, uvProjFrom: undefined }); }); }}
              title="Freeze projected UVs from the current 3D viewpoint"
              className="shrink-0 px-1.5 py-1 rounded text-micro border bg-surface-2 border-line-1 text-fg-2 hover:text-fg-1"
              {...help('scene3d.model-uv-bake')}
            >From view</button>
          </Tooltip>
        </div>
      )}
      {/* Footprint + occlusion controls — only meaningful while something is being projected. Soft
          edge fades the content out at the edge of the projector's frustum so two projectors covering
          one object cross-fade instead of meeting at a hard cookie edge; cull drops faces turned away
          from it; Occlude is the general case — it stops content reaching geometry that something
          else is standing in front of, which cull cannot answer. */}
      {isMeshModel(m) && (m.layerId || m.surfaceId) && m.uvMode === 'projected' && (
        <>
        <div className="flex items-center gap-1.5 text-mini">
          {/* VP3-3: from a tracked camera the same ramp is the inner/outer frustum cross-fade — named for that. */}
          <span className="text-fg-2 shrink-0">{followId !== null ? 'Edge feather' : 'Edge'}</span>
          <Tooltip id="scene3d.model-uv-soft">
            <input
              type="number" min={0} max={0.5} step={0.02}
              value={m.uvProjSoft ?? 0}
              onChange={(e) => a.updateModel(m.id, { uvProjSoft: Math.max(0, Math.min(0.5, Number(e.target.value) || 0)) })}
              className="w-16 bg-surface-0 border border-line-1 rounded px-1.5 py-1 text-fg-1 num text-micro focus:border-accent focus:outline-none"
              {...help('scene3d.model-uv-soft')}
            />
          </Tooltip>
          <Tooltip id="scene3d.model-uv-cull">
            <label className="flex items-center gap-1.5 cursor-pointer text-fg-2" {...help('scene3d.model-uv-cull')}>
              <input
                type="checkbox"
                checked={!!m.uvProjCull}
                onChange={(e) => a.updateModel(m.id, { uvProjCull: e.target.checked || undefined })}
                className="bg-surface-0 border-line-2 rounded text-accent focus:ring-0"
              />
              Cull back faces
            </label>
          </Tooltip>
        </div>
        <div className="flex items-center gap-1.5 text-mini">
          <Tooltip id="scene3d.model-uv-occlude">
            <label className="flex items-center gap-1.5 cursor-pointer text-fg-2" {...help('scene3d.model-uv-occlude')}>
              <input
                type="checkbox"
                // ABSENCE MEANS ON — see SceneModel.uvProjOccludeOff for why the persisted field is
                // named for the OFF polarity. `|| undefined` keeps a default-on model's record clean.
                checked={!m.uvProjOccludeOff}
                onChange={(e) => a.updateModel(m.id, { uvProjOccludeOff: !e.target.checked || undefined })}
                className="bg-surface-0 border-line-2 rounded text-accent focus:ring-0"
              />
              Occlude
            </label>
          </Tooltip>
          <span className="text-fg-2 shrink-0">Bias</span>
          <Tooltip id="scene3d.model-uv-bias">
            <input
              type="number" min={0} max={1} step={0.01}
              value={m.uvProjBias ?? DEFAULT_BIAS_M}
              onChange={(e) => a.updateModel(m.id, { uvProjBias: Math.max(0, Math.min(1, Number(e.target.value) || 0)) })}
              disabled={!!m.uvProjOccludeOff}
              className="w-16 bg-surface-0 border border-line-1 rounded px-1.5 py-1 text-fg-1 num text-micro focus:border-accent focus:outline-none disabled:opacity-40"
              {...help('scene3d.model-uv-bias')}
            />
          </Tooltip>
          <span className="text-fg-3 shrink-0">m</span>
        </div>
        {/* VP3-3 — THE OUTER FRUSTUM (SceneModel.uvProjUnder): what the screen shows outside the camera's view, blended
            across the edge feather. Shown for a tracked-camera projection, or wherever one is already set. */}
        {(followId !== null || m.uvProjUnder) && (
          <UnderSourceRow model={m} surfaces={surfaces} cameras={vpCameras}
            onChange={(u) => a.updateModel(m.id, { uvProjUnder: u })} />
        )}
        </>
      )}
      <VectorField label="Scale" unit="×" step={0.1} min={0.0001} commit={BLUR} axes={[
        { key: 'X', value: sx, onChange: (v) => a.updateModel(m.id, { scaleXYZ: [Math.max(0.0001, v), sy, sz] }) },
        { key: 'Y', value: sy, onChange: (v) => a.updateModel(m.id, { scaleXYZ: [sx, Math.max(0.0001, v), sz] }) },
        { key: 'Z', value: sz, onChange: (v) => a.updateModel(m.id, { scaleXYZ: [sx, sy, Math.max(0.0001, v)] }) },
      ]} />
      {isMeshModel(m) && (
        <>
          <div className="flex gap-1.5">
            {[1, 10, 100, 1000].map((v) => (
              <button key={v} onClick={() => a.updateModel(m.id, { scaleXYZ: [v, v, v] })} className="flex-1 px-1 py-0.5 rounded-sm bg-surface-2 border border-line-1 text-fg-2 hover:text-fg-1 num text-micro">×{v}</button>
            ))}
          </div>
          <div className="flex items-center gap-1.5 text-mini">
            <span className="text-fg-2 shrink-0">Fit longest</span>
            <input
              type="number" min={0.01} step={0.5} value={fitMeters}
              onChange={(e) => { const v = parseFloat(e.target.value); if (v > 0) setFitMeters(v); }}
              className={numCls}
            />
            <span className="text-fg-3">m</span>
            <Tooltip id="scene3d.model-fit">
              <button
                onClick={() => { const nat = modelNaturalSizes[m.id]; if (nat) { const s = fitMeters / nat; a.updateModel(m.id, { scaleXYZ: [s, s, s] }); } }}
                disabled={!modelNaturalSizes[m.id]}
                className="px-2 py-0.5 rounded-sm bg-accent text-black hover:bg-accent-hover num text-micro disabled:opacity-40"
                {...help('scene3d.model-fit')}
              >Fit</button>
            </Tooltip>
          </div>
        </>
      )}
      <VectorField label="Position" unit="m" step={0.1} commit={BLUR} axes={[
        { key: 'X', value: m.position.x, onChange: (v) => a.updateModel(m.id, { position: { ...m.position, x: v } }) },
        { key: 'Y', value: m.position.y, onChange: (v) => a.updateModel(m.id, { position: { ...m.position, y: v } }) },
        { key: 'Z', value: m.position.z, onChange: (v) => a.updateModel(m.id, { position: { ...m.position, z: v } }) },
      ]} />
      <VectorField label="Rotation" unit="°" step={5} commit={BLUR} axes={[
        { key: 'X', value: m.rotation.x, onChange: (v) => a.updateModel(m.id, { rotation: { ...m.rotation, x: v } }) },
        { key: 'Y', value: m.rotation.y, onChange: (v) => a.updateModel(m.id, { rotation: { ...m.rotation, y: v } }) },
        { key: 'Z', value: m.rotation.z, onChange: (v) => a.updateModel(m.id, { rotation: { ...m.rotation, z: v } }) },
      ]} />
    </>
  );
};

// ── Lighting ────────────────────────────────────────────────────────────────────────────────
// SAVED VIEWS (plans/3d-workbench.md Phase 1, item 5) — the list behind the view picker's "Saved views":
// go to one, rename it, delete it, or save where you are looking from now. The views live in the project
// (Scene3D.views), so every change here is a document edit and one undo step. Editor-only: going to a view
// moves the EDITOR's camera, which a panel window does not have (contexts/index.tsx registers it there).
export const SceneViewsPanel: React.FC = () => {
  const { scene3D } = useEditorPick('scene3D');
  const a = useEditorActions();
  const prompt = usePrompt();
  const views = scene3D.views ?? [];
  const save = async () => {
    const pose = capturePose();
    if (!pose) return;
    const name = await prompt({ title: 'Save view', initial: nextNumberedName('View', views), confirmLabel: 'Save' });
    if (!name) return;
    a.sceneConfig({ views: [...views, { id: `view_${Date.now().toString(36)}`, name, ...pose }] });
  };
  const rename = async (id: string) => {
    const v = views.find((x) => x.id === id);
    if (!v) return;
    const name = await prompt({ title: 'Rename view', initial: v.name, confirmLabel: 'Rename' });
    if (!name) return;
    a.sceneConfig({ views: views.map((x) => (x.id === id ? { ...x, name } : x)) });
  };
  return (
    <div className="space-y-2">
      {/* The floor grid and its numbers — HERE, not under Lighting where they were (the owner, 2026-12-03: "i should see
          in the inspector the grid toggle, now i don't see it and i can't hide it" — Lighting opens collapsed, and a grid
          is not light). One idea in two halves: where the floor is, and how big it is. Both `!== false`, the
          absent-means-ON idiom the 3D view draws by: the Grid row once read the raw flag, so a project without it showed
          the switch OFF over a visible grid, and the first click turned it "on" — nothing changed. */}
      <Toggle label="Grid" checked={scene3D.gridVisible !== false} helpId="scene3d.grid" onChange={(v) => a.sceneConfig({ gridVisible: v })} />
      <Toggle label="Grid numbers" checked={scene3D.gridLabels !== false} helpId="scene3d.grid-labels"
        onChange={(v) => a.sceneConfig({ gridLabels: v })} />
      {views.length === 0 ? (
        <p className="text-mini text-fg-2">No saved views yet. Frame the venue the way you want to see it again, then save it — it travels with the project.</p>
      ) : (
        <div className="border border-line-1 rounded-sm divide-y divide-line-2">
          {views.map((v) => (
            <div key={v.id} className="group flex items-center gap-1.5 px-2 py-1">
              <button onClick={() => applyPose(v)} title={`Go to “${v.name}” (${viewLabel(v.kind)})`}
                      className="flex-1 min-w-0 text-left text-xs text-fg-1 truncate">{v.name}</button>
              <span className="text-micro text-fg-3 shrink-0">{viewLabel(v.kind)}</span>
              <button onClick={() => { void rename(v.id); }} title="Rename" aria-label={`Rename ${v.name}`} className="p-0.5 text-fg-3 hover:text-fg-1"><Pencil size={11} /></button>
              <button onClick={() => a.sceneConfig({ views: views.filter((x) => x.id !== v.id) })} title="Delete" aria-label={`Delete ${v.name}`} className="p-0.5 text-fg-3 hover:text-danger"><Trash2 size={11} /></button>
            </div>
          ))}
        </div>
      )}
      <Button variant="tonal" size="sm" className="w-full" onClick={() => { void save(); }}><Camera size={12} /> Save current view…</Button>
    </div>
  );
};

/** R2-2: photo mode's progress (the engine says how far it has refined) and Save still — the engine window's picture
 *  as a PNG, wherever the operator chooses (main asks). */
const PhotoStatus: React.FC = () => {
  const [p, setP] = useState<{ state: string; samples: number; of: number } | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  useEffect(() => window.artlux.onNativeEngineView3dPhoto?.((x) => setP(x)), []);
  const save = async () => {
    const r = await window.artlux.nativeEngineView3dSave?.();
    if (r) setSaid(r.ok ? `Saved ${r.path ?? ''}` : `Not saved — ${r.error ?? 'unknown error'}`);
  };
  const line = !p || p.state === 'idle' ? null : p.state === 'done' ? `Refined (${p.samples} samples)` : `Refining… ${p.samples} / ${p.of}`;
  return (
    <div className="flex flex-col gap-1 py-0.5" {...help('scene3d.save-still')}>
      {line && <div className="text-micro text-fg-2">{line}</div>}
      <Button variant="tonal" size="sm" className="w-full" onClick={() => { void save(); }}><Camera size={12} /> Save still…</Button>
      {said && <div className="text-micro text-fg-3 break-all">{said}</div>}
    </div>
  );
};

/** THE RENDERING ENGINE'S SETTINGS (scene3D.render) — everything the engine window's Rendered look is tuned by, grouped;
 *  a value set here shows ↺ (back to the default); "Reset all" clears them. Saved with the show. */
type NumKey = { [K in keyof Scene3DRender]-?: Required<Scene3DRender>[K] extends number ? K : never }[keyof Scene3DRender];
type BoolKey = { [K in keyof Scene3DRender]-?: Required<Scene3DRender>[K] extends boolean ? K : never }[keyof Scene3DRender];
const RenderGroup: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <div className="flex flex-col gap-1 pt-1">
    <div className="text-micro text-fg-3 uppercase tracking-wide">{title}</div>
    {children}
  </div>
);
/** What the native engine on THIS machine can do, asked once per mount: is it running (Windows, not switched off in
 *  Preferences ▸ Engine), and was it built with DLSS. DLSS IS A BUILD FEATURE: a stable build ships without it (until
 *  NVIDIA agrees), and then every Upscaling choice draws as Off (SMAA) — main answers from the engine's own folder
 *  (engineHasDlss), so the panel can say so instead of offering choices that all look the same (found testing
 *  v0.39.0-rc.2; owner 2026-12-17). `null` = not answered yet. */
function useEngineCaps(): { engineOn: boolean | null; dlss: boolean | null } {
  const [engineOn, setEngineOn] = useState<boolean | null>(null);
  const [dlss, setDlss] = useState<boolean | null>(null);
  useEffect(() => {
    let alive = true;
    void window.artlux?.nativeEngineEnabled?.().then((v) => { if (alive) setEngineOn(!!v); }, () => { if (alive) setEngineOn(false); });
    void (window.artlux?.nativeEngineDlss?.() ?? Promise.resolve(false)).then((v) => { if (alive) setDlss(!!v); }, () => { if (alive) setDlss(false); });
    return () => { alive = false; };
  }, []);
  return { engineOn, dlss };
}

export const SceneRenderingPanel: React.FC = () => {
  const { scene3D } = useEditorPick('scene3D');
  const a = useEditorActions();
  const r: Scene3DRender = scene3D.render ?? {};
  const put = (next: Scene3DRender) => a.sceneConfig({ render: next });
  const back = (k: keyof Scene3DRender) => { const next = { ...r }; delete next[k]; put(next); };
  const resetBtn = (k: keyof Scene3DRender) => r[k] === undefined ? null : (
    <button title="Back to the default" aria-label="Back to the default" onClick={() => back(k)} className="text-fg-3 hover:text-fg-1 text-micro px-0.5">↺</button>
  );
  const num = (k: NumKey, label: string, step: number, lo: number, hi: number, helpId: string) => (
    <div className="flex items-center gap-1">
      <div className="flex-1"><NumRow label={label} value={r[k] ?? RENDER_DEFAULTS[k]} step={step} helpId={helpId}
        onChange={(v) => put({ ...r, [k]: Math.max(lo, Math.min(hi, v)) })} /></div>
      {resetBtn(k)}
    </div>
  );
  const tog = (k: BoolKey, label: string, helpId: string) => (
    <div className="flex items-center gap-1">
      <div className="flex-1"><Toggle label={label} checked={r[k] ?? RENDER_DEFAULTS[k]} helpId={helpId} onChange={(v) => put({ ...r, [k]: v })} /></div>
      {resetBtn(k)}
    </div>
  );
  // P3: the HDRI the scene is lit by (scene3D.environmentMap) — absent: the built-in studio room.
  const em = scene3D.environmentMap;
  const moveCentre = useBackdropGizmo();
  const putEnv = (next: Scene3DEnvironmentMap | undefined) => a.sceneConfig({ environmentMap: next });
  const chooseEnv = async () => {
    const path = await window.artlux?.pickEnvironment?.();
    if (path) putEnv({ ...(em ?? {}), path });
  };
  // WITHOUT THE ENGINE THESE SETTINGS DRAW NOTHING HERE. The native engine runs on Windows only (macOS / Linux keep
  // the browser engine — never the other way round), and an operator can switch it off in Preferences ▸ Engine. The
  // controls stay — they are saved with the show, which may play on a Windows machine — but say so, instead of
  // sliders that silently do nothing (found testing v0.39.0-rc.2 on the open list "engine-only 3D controls on macOS").
  const { engineOn } = useEngineCaps();
  return (
    <>
      {engineOn === false && (
        <div className="text-mini text-fg-3 pb-1">
          These settings shape the native engine's 3D window — the Rendered look, photo mode and upscaling. The engine is
          not running on this machine ({/win/i.test(navigator.platform) ? 'turned off in Preferences ▸ Engine' : 'it runs on Windows only'}),
          so they change nothing here. They are saved with the show.
        </div>
      )}
      <RenderGroup title="Environment">
        <div className="flex items-center gap-1 text-mini" {...help('scene3d.render-environment')}>
          <span className="flex-1 min-w-0 truncate text-fg-2" title={em?.path ?? 'The built-in studio room'}>
            {em ? em.path.split(/[\\/]/).pop() : 'Studio room (built in)'}
          </span>
          <Button variant="tonal" size="sm" onClick={() => { void chooseEnv(); }}>{em ? 'Change…' : 'Choose HDRI…'}</Button>
          {em && <button title="Back to the studio room" aria-label="Back to the studio room" onClick={() => putEnv(undefined)}
            className="text-fg-3 hover:text-fg-1 text-micro px-0.5">↺</button>}
        </div>
        {em && <NumRow label="Intensity" value={em.intensity ?? ENV_MAP_DEFAULTS.intensity} step={0.05} helpId="scene3d.render-environment"
          onChange={(v) => putEnv({ ...em, intensity: Math.max(0, Math.min(16, v)) })} />}
        {em && <NumRow label="Rotation (°)" value={em.rotation ?? ENV_MAP_DEFAULTS.rotation} step={5} helpId="scene3d.render-environment"
          onChange={(v) => putEnv({ ...em, rotation: ((((v + 180) % 360) + 360) % 360) - 180 })} />}
        {/* P4 — the panorama SEEN (Unreal's HDRI Backdrop): behind everything, or a dome whose ground the venue stands on. */}
        {em && (
          <div className="flex items-center justify-between gap-2 text-mini" {...help('scene3d.render-backdrop')}>
            <span className="text-fg-2">Backdrop</span>
            <select value={em.backdrop ?? ENV_MAP_DEFAULTS.backdrop}
              onChange={(e) => putEnv({ ...em, backdrop: e.target.value as Scene3DBackdrop })}
              className="w-32 bg-surface-0 border border-line-1 rounded px-1.5 py-1 text-fg-1 text-micro focus:border-accent focus:outline-none">
              <option value="off">Off</option>
              <option value="sky">Sky</option>
              <option value="grounded">Grounded</option>
            </select>
          </div>
        )}
        {em && (em.backdrop ?? 'off') !== 'off' && <NumRow label="Blur" value={em.blur ?? ENV_MAP_DEFAULTS.blur} step={0.05} helpId="scene3d.render-backdrop"
          onChange={(v) => putEnv({ ...em, blur: Math.max(0, Math.min(1, v)) })} />}
        {em && em.backdrop === 'grounded' && <NumRow label="Camera height (m)" value={em.groundHeight ?? ENV_MAP_DEFAULTS.groundHeight} step={0.1} helpId="scene3d.render-backdrop"
          onChange={(v) => putEnv({ ...em, groundHeight: Math.max(0.05, Math.min(100, v)) })} />}
        {em && em.backdrop === 'grounded' && <NumRow label="Size (m)" value={em.groundSize ?? ENV_MAP_DEFAULTS.groundSize} step={5} helpId="scene3d.render-backdrop"
          onChange={(v) => putEnv({ ...em, groundSize: Math.max(5, Math.min(2000, v)) })} />}
        {/* Unreal's Projection Center (x, height, z) — typed here or dragged in the 3D view — and Lighting Distance Factor. */}
        {em && em.backdrop === 'grounded' && <NumRow label="Centre X (m)" value={em.groundX ?? ENV_MAP_DEFAULTS.groundX} step={0.1} helpId="scene3d.render-backdrop"
          onChange={(v) => putEnv({ ...em, groundX: v })} />}
        {em && em.backdrop === 'grounded' && <NumRow label="Centre Z (m)" value={em.groundZ ?? ENV_MAP_DEFAULTS.groundZ} step={0.1} helpId="scene3d.render-backdrop"
          onChange={(v) => putEnv({ ...em, groundZ: v })} />}
        {em && em.backdrop === 'grounded' && <NumRow label="Lighting distance" value={em.lightingDistance ?? ENV_MAP_DEFAULTS.lightingDistance} step={0.05} helpId="scene3d.render-backdrop"
          onChange={(v) => putEnv({ ...em, lightingDistance: Math.max(0.01, Math.min(1, v)) })} />}
        {em && em.backdrop === 'grounded' && (
          <div {...help('scene3d.render-backdrop')}>
            <Button variant={moveCentre ? 'primary' : 'tonal'} size="sm" className="w-full" onClick={() => setBackdropGizmo(!moveCentre)}>
              <Move size={12} /> {moveCentre ? 'Done moving the centre' : 'Move centre in 3D'}
            </Button>
          </div>
        )}
      </RenderGroup>
      <RenderGroup title="Haze">
        {num('hazeScatter', 'Scattering', 0.05, 0, 10, 'scene3d.render-haze')}
        {num('hazeAbsorb', 'Absorption', 0.005, 0, 1, 'scene3d.render-haze')}
        {num('hazeRange', 'Range (m)', 5, 5, 400, 'scene3d.render-haze')}
        {num('beamSmoothing', 'Beam smoothing', 0.05, 0, 0.98, 'scene3d.render-haze')}
        {num('beamSamples', 'Beam samples (0 auto)', 1, 0, 16, 'scene3d.render-haze')}
      </RenderGroup>
      <RenderGroup title="Bloom & exposure">
        {num('exposure', 'Exposure', 0.05, 0.05, 8, 'scene3d.render-bloom')}
        {num('bloomStrength', 'Bloom strength', 0.05, 0, 4, 'scene3d.render-bloom')}
        {num('bloomRadius', 'Bloom radius', 0.05, 0, 1, 'scene3d.render-bloom')}
        {num('bloomThreshold', 'Bloom threshold', 0.1, 0, 16, 'scene3d.render-bloom')}
      </RenderGroup>
      <RenderGroup title="Lighting">
        {num('envIntensity', 'Room fill', 0.01, 0, 2, 'scene3d.render-lighting')}
        {num('aoRadius', 'Contact shadow reach (m)', 0.05, 0.05, 5, 'scene3d.render-lighting')}
        {num('reflectCutoff', 'Reflections up to roughness', 0.05, 0.05, 1, 'scene3d.render-lighting')}
        {tog('shadows', 'Shadows', 'scene3d.render-lighting')}
        {tog('softShadows', 'Soft shadows', 'scene3d.render-lighting')}
        {tog('tracedAO', 'Contact shadows (traced)', 'scene3d.render-lighting')}
        {tog('bounce', 'Light bounces', 'scene3d.render-lighting')}
        {tog('screenLight', 'Screens light the room', 'scene3d.render-lighting')}
        {tog('reflections', 'Reflections', 'scene3d.render-lighting')}
        {tog('reflectHaze', 'Beams in reflections', 'scene3d.render-lighting')}
        {tog('projectorLight', 'Projectors light the room', 'scene3d.render-lighting')}
      </RenderGroup>
      <RenderGroup title="Scans">
        {num('splatBudget', 'Splat budget (millions)', 0.5, 0.25, 64, 'scene3d.render-scans')}
        {num('splatMemory', 'Splat memory (MB)', 256, 256, 65536, 'scene3d.render-scans')}
      </RenderGroup>
      <RenderGroup title="Photo mode">
        {num('photoSamples', 'Samples', 64, 16, 16384, 'scene3d.render-photo')}
        {num('photoBounces', 'Bounces', 1, 1, 8, 'scene3d.render-photo')}
        {num('photoDelay', 'Start after still (s)', 0.1, 0, 10, 'scene3d.render-photo')}
      </RenderGroup>
      <Button variant="tonal" size="sm" className="w-full mt-1" disabled={Object.keys(r).length === 0} onClick={() => put({})}>Reset all to defaults</Button>
    </>
  );
};

export const SceneLightingPanel: React.FC = () => {
  const { dlss } = useEngineCaps();
  const { scene3D } = useEditorPick('scene3D');
  const a = useEditorActions();
  return (
    <>
      <NumRow label="Light gain" value={scene3D.lightIntensity} step={0.1} helpId="scene3d.light-gain" onChange={(v) => a.sceneConfig({ lightIntensity: Math.max(0, v) })} />
      {/* Haze is what makes a beam visible at all. Turning it to 0 shows the room as it will look
          WITHOUT atmosphere — pools of light on surfaces and no beams in the air — which is the
          honest preview for a venue that is not hazing. */}
      <NumRow label="Haze" value={scene3D.hazeDensity ?? 0.35} step={0.05} helpId="scene3d.haze"
        onChange={(v) => a.sceneConfig({ hazeDensity: Math.max(0, Math.min(1, v)) })} />
      {/* Beside Haze because they are the two halves of "can I see the beam": haze is how the room
          will look, the cone is where the head is pointed. A venue with no haze needs the second. */}
      {/* The two "how strong does it read" knobs of the Rendered look: the bloom round bright lights, and the
          projectors' beams in the haze (engine window). Multipliers, 1 = as designed. */}
      <NumRow label="Glow" value={scene3D.glowStrength ?? 1} step={0.1} helpId="scene3d.glow"
        onChange={(v) => a.sceneConfig({ glowStrength: Math.max(0, Math.min(4, v)) })} />
      <NumRow label="Projector beams" value={scene3D.projectorBeams ?? 1} step={0.1} helpId="scene3d.projector-beams"
        onChange={(v) => a.sceneConfig({ projectorBeams: Math.max(0, Math.min(4, v)) })} />
      <NumRow label="LED light" value={scene3D.ledLights ?? 1} step={0.1} helpId="scene3d.led-lights"
        onChange={(v) => a.sceneConfig({ ledLights: Math.max(0, Math.min(4, v)) })} />
      {/* R3 — the engine window's antialiasing / upscaling (DLSS on an RTX GPU; SMAA elsewhere). */}
      <Tooltip id="scene3d.upscaling">
        <div className="flex items-center justify-between gap-2 text-mini" {...help('scene3d.upscaling')}>
          <span className="text-fg-2">Upscaling</span>
          {dlss === false ? (
            <span className="text-fg-3 text-right" title="This build of ArtLux has no NVIDIA DLSS: the engine window smooths edges with SMAA, and the traced light that needs DLSS is off. The project's Upscaling choice is kept for a machine that has it.">
              SMAA (no DLSS in this build)
            </span>
          ) : (
          <select value={scene3D.upscaling ?? 'auto'}
            onChange={(e) => a.sceneConfig({ upscaling: e.target.value as NonNullable<typeof scene3D.upscaling> })}
            className="w-32 bg-surface-0 border border-line-1 rounded px-1.5 py-1 text-fg-1 text-micro focus:border-accent focus:outline-none">
            <option value="auto">Auto</option>
            <option value="dlaa">DLAA (full size)</option>
            <option value="quality">Quality</option>
            <option value="balanced">Balanced</option>
            <option value="performance">Performance</option>
            <option value="ultra">Ultra performance</option>
            <option value="off">Off (SMAA)</option>
          </select>
          )}
        </div>
      </Tooltip>
      {/* R2-2 — photo mode: once nothing moves, the engine window's path tracer refines the picture; anything moving
          returns the real-time look. Off by default (the picture visibly changes when refining starts — owner). */}
      <Toggle label="Refine when still" checked={!!scene3D.refineStill} helpId="scene3d.refine-still"
        onChange={(v) => a.sceneConfig({ refineStill: v })} />
      <PhotoStatus />
      <Toggle label="Beam cones" checked={scene3D.beamCones !== false} helpId="scene3d.beam-cones"
        onChange={(v) => a.sceneConfig({ beamCones: v })} />
      <Toggle label="Ambient (env)" checked={scene3D.environment} helpId="scene3d.ambient-env" onChange={(v) => a.sceneConfig({ environment: v })} />
    </>
  );
};

// ── Tracking (the scene-viz overlays) ───────────────────────────────────────────────────────
// Its own section rather than a tail on Lighting: these are three separate tracking SOURCES, each
// with sub-options, and they had grown to outweigh the lighting controls they were tacked onto.
//
// Every flag here lives on `Scene3D` (core persisted state) and gates a PLUGIN's scene-viz
// contribution — core owns the flag, the plugin owns what it draws. That split is why a toggle can
// stay in core while nothing here imports lidar-tracking, mediapipe or augmenta.
export const SceneTrackingPanel: React.FC = () => {
  const { scene3D } = useEditorPick('scene3D');
  const a = useEditorActions();
  // THE WAY TO THE AUTHORING SURFACE, from the place an operator is already standing when they think
  // about zones. Everything else in this section VIEWS or TUNES them; the rectangles themselves are
  // drawn in a dock tab, and this column is where people came looking for it.
  //
  // Gated on a panel actually declaring that action, so with the tracking plugin disabled the button is
  // absent rather than dead — core names a plugin's action id here and nothing else about it.
  const hasZoneEditor = panelRegistry.all().some((p) => p.menuAction === ZONE_EDITOR_ACTION);
  return (
    <>
      {hasZoneEditor && (
        <Button size="sm" variant="ghost" className="w-full" onClick={() => a.menuAction(ZONE_EDITOR_ACTION)}>
          <Radar size={12} /> Draw trigger zones…
        </Button>
      )}
      <Toggle label="Tracking zones (LiDAR)" checked={scene3D.trackingViz ?? false} helpId="scene3d.tracking-viz" onChange={(v) => a.sceneConfig({ trackingViz: v })} />
      {scene3D.trackingViz && (
        <div className="pl-2 border-l border-line-1 space-y-2">
          <NumRow label="Smoothing" value={scene3D.trackingSmoothing ?? 0.5} step={0.05} helpId="scene3d.tracking-smoothing" onChange={(v) => a.sceneConfig({ trackingSmoothing: Math.max(0, Math.min(1, v)) })} />
          <NumRow label="Predict (ms)" value={scene3D.trackingPredictMs ?? 80} step={10} helpId="scene3d.tracking-predict" onChange={(v) => a.sceneConfig({ trackingPredictMs: Math.max(0, Math.min(300, v)) })} />
          <Toggle label="Show IDs" checked={scene3D.trackingLabels !== false} helpId="scene3d.tracking-labels" onChange={(v) => a.sceneConfig({ trackingLabels: v })} />
          {/* THE ON-SITE ZONE DWELL. The venue-wide default every trigger zone follows — the value you
              reach for when arrivals feel laggy or a standing visitor drops out, because the real room
              flickers differently from the recording it was tuned against. A zone can still override it
              in the Trigger Zones panel; this moves all the rest at once. See docs/TRACKING_SYNC.md. */}
          <NumRow label="Zone enter dwell (s)" value={scene3D.trackingZoneEnterSec ?? 0.2} step={0.05} helpId="scene3d.zone-enter-dwell" onChange={(v) => a.sceneConfig({ trackingZoneEnterSec: Math.max(0, Math.min(10, v)) })} />
          <NumRow label="Zone exit dwell (s)" value={scene3D.trackingZoneExitSec ?? 0.5} step={0.05} helpId="scene3d.zone-exit-dwell" onChange={(v) => a.sceneConfig({ trackingZoneExitSec: Math.max(0, Math.min(10, v)) })} />
        </div>
      )}
      <Toggle label="Camera pose markers (MediaPipe)" checked={scene3D.mediapipeViz ?? false} helpId="scene3d.mediapipe-viz" onChange={(v) => a.sceneConfig({ mediapipeViz: v })} />
      <Toggle label="Augmenta field + objects" checked={scene3D.augmentaViz ?? false} helpId="scene3d.augmenta-viz" onChange={(v) => a.sceneConfig({ augmentaViz: v })} />
      <Toggle label="Merge people (2 blobs → 1)" checked={scene3D.trackingMergePeople ?? false} helpId="scene3d.merge-people" onChange={(v) => a.sceneConfig({ trackingMergePeople: v })} />
      {scene3D.trackingMergePeople && (
        <div className="pl-2 border-l border-line-1 space-y-2">
          <NumRow label="Merge radius (m)" value={scene3D.trackingMergeRadius ?? 0.8} step={0.05} helpId="scene3d.merge-radius" onChange={(v) => a.sceneConfig({ trackingMergeRadius: Math.max(0.05, Math.min(3, v)) })} />
        </div>
      )}
    </>
  );
};
