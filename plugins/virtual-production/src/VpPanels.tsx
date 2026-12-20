// The Virtual Production context's two panels: the camera list (browser) and the selected camera (inspector).
//
// Both read the render-free store (vpStore) through useSyncExternalStore — it fires ≤4 Hz, never per tracker packet —
// and both are React.memo'd: the editor repaints per frame during playback and a native <select> would otherwise
// drop the operator's pick mid-interaction (CLAUDE.md). Colour is status only (DESIGN-SYSTEM.md): the dot is
// ok / warn / neutral; nothing gets a per-camera hue.

import React, { memo, useEffect, useSyncExternalStore } from 'react';
import { Plus, Trash2, Video } from 'lucide-react';
import type { PanelProps } from '@artlux/sdk/renderer';
import type { TrackedCamera, VpAxes } from '../../../shared/protocol';
import { Button, IconButton, Field, NumberField, Select, ListRow, Segmented, Toggle } from '@/components/ui'; // host UI primitives (presentational)
import { useToast } from '@/components/ui/feedback';   // refusals are toasts, never a silent no-op
import { help as helpTip } from '@/services/helpBus';  // F1 / hover help (help/entries/vp.ts)
import * as vpStore from './vpStore';
import { MeasureDelay } from './vpDelay';
import { VpLtcSection } from './VpLtc';
import { VpStageOutline, VpStageInspector } from './VpStages';
import { VpShootPanel, VpShootLock } from './VpShoot';
import { managedBy } from './vpStage';
import { stageFromPose } from './vpPlace';
import { addCamera, patchCamera, removeCamera, quatFromPanTiltRoll, panTiltRollFromQuat, isFixed, portOf, DEFAULT_FREED_PORT } from './vpModel';

function useVp(): number { return useSyncExternalStore(vpStore.subscribe, vpStore.getRev); }

const f1 = (n: number): string => n.toFixed(1);
const f3 = (n: number): string => n.toFixed(3);

/** ok (receiving, fresh) · stale (configured, nothing fresh) — status colour only. */
function StatusDot({ cam }: { cam: TrackedCamera }): React.ReactElement {
  // VP3-3: a FIXED camera has no tracker to hear — it is always where its stage offset puts it, so always ok.
  if (isFixed(cam)) return <span className="inline-block w-2 h-2 rounded-full shrink-0 bg-ok" title="fixed — no tracker" aria-label="fixed — no tracker" />;
  const p = vpStore.pose(cam.id);
  const stale = vpStore.isStale(p);
  const cls = !p ? 'bg-surface-4' : stale ? 'bg-warn' : 'bg-ok';
  const label = !p ? 'no data yet' : stale ? 'stale — no fresh pose' : 'receiving';
  return <span className={`inline-block w-2 h-2 rounded-full shrink-0 ${cls}`} title={label} aria-label={label} />;
}

/** Why tracking cannot run on this machine right now (it is the engine's; with the engine off nothing listens). */
function EngineNotice(): React.ReactElement | null {
  const e = vpStore.engineStatus();
  if (e.state === 'unknown') return null;
  if (!e.on) {
    return (
      <div className="text-mini text-fg-2 bg-surface-2 border border-line-1 rounded p-2 space-y-1">
        <div className="text-warn font-medium">Tracking needs the native engine</div>
        <div>The engine binds the tracker's UDP ports and reads the camera pose; it is off for this run ({e.why}). The
          cameras below are kept with the project and start listening on a machine where the engine runs (Windows,
          not switched off in Preferences).</div>
      </div>
    );
  }
  if (e.state !== 'up') {
    return <div className="text-mini text-warn">The engine is {e.state} — tracking resumes when it is up.</div>;
  }
  return null;
}

// ── Browser: the camera list ────────────────────────────────────────────────────────────────────
export const VpCameraList = memo(function VpCameraList(_props: PanelProps) {
  useVp();
  // UX4: "the VP workspace is open" = this browser is mounted — the 3D placement handle shows only then.
  useEffect(() => vpStore.workspaceMounted(), []);
  const vp = vpStore.doc();
  const sel = vpStore.selectedId();
  if (!vpStore.hasDocument()) return <div className="p-2 text-mini text-fg-2">No project document in this window.</div>;
  // UX6: Shoot mode takes the browser column (VpShoot.tsx) — no setup control while the camera rolls.
  if (vpStore.isShoot()) return <VpShootPanel />;
  const add = (): void => {
    const next = addCamera(vp);
    vpStore.setDoc(next);
    vpStore.select(next.cameras[next.cameras.length - 1]?.id ?? null);
  };
  return (
    <div className="flex flex-col gap-2 p-2">
      <EngineNotice />
      {/* UX6: into Shoot mode — the take-time controls (worlds, exposure, freeze, hide inner). */}
      <Button size="sm" onClick={() => vpStore.setShoot(true)} {...helpTip('vp.shoot')}>Shoot mode</Button>
      {/* UX3: the Stages first — the operator's intent; the cameras below are what a Stage is built from. */}
      <VpStageOutline />
      <div className="text-mini uppercase text-fg-2 pt-2 border-t border-line-1">Cameras</div>
      {vp.cameras.length === 0 && (
        <div className="text-mini text-fg-2">No tracked camera yet. Add one, then point the tracker's FreeD output at
          this computer's IP address and the camera's port.</div>
      )}
      <div className="flex flex-col">
        {vp.cameras.map((c) => {
          const p = vpStore.pose(c.id);
          return (
            <ListRow key={c.id} selected={c.id === sel} onClick={() => vpStore.select(c.id)} ariaLabel={c.name}
              icon={<Video size={12} />}>
              <span className="flex items-center gap-2 min-w-0 w-full">
                <StatusDot cam={c} />
                <span className="truncate flex-1">{c.name}</span>
                {managedBy(vp, c.id) && <span className="text-micro text-fg-3 shrink-0" title={`Managed by ${managedBy(vp, c.id)!.name}`}>stage eye</span>}
                <span className="font-mono text-micro text-fg-3">{isFixed(c) ? 'fixed' : `:${portOf(c)}`}</span>
                <span className="font-mono text-micro text-fg-2 w-12 text-right">{!isFixed(c) && p && !vpStore.isStale(p) ? `${Math.round(p.hz)} Hz` : '—'}</span>
              </span>
            </ListRow>
          );
        })}
      </div>
      <Button size="sm" onClick={add}><Plus size={12} className="inline mr-1" />Add camera</Button>
      {/* VP3-2: the models marked as the virtual world (a model's "Virtual world (VP)" switch in the 3D scene). */}
      <section className="space-y-1 pt-2 border-t border-line-1">
        <div className="text-mini uppercase text-fg-2">World</div>
        {vpStore.world().length === 0
          ? <div className="text-micro text-fg-3">No model is the virtual world yet — select a model in the 3D scene and turn on Virtual world (VP).</div>
          : vpStore.world().map((m) => <div key={m.id} className="text-mini text-fg-1 truncate">{m.name}</div>)}
      </section>
      {/* VP4 §5.3: the LTC timecode input (VpLtc.tsx). */}
      <VpLtcSection />
      <ShowIn3D />
    </div>
  );
});

/** UX4 §6: which VP overlays the 3D view draws — a view preference of this machine, not the show's. */
function ShowIn3D(): React.ReactElement {
  const o = vpStore.overlays();
  return (
    <section className="space-y-1 pt-2 border-t border-line-1" {...helpTip('vp.overlays')}>
      <div className="text-mini uppercase text-fg-2">Show in 3D</div>
      <Toggle label="Frustum border on screens" checked={o.border} onChange={(v) => vpStore.setOverlays({ border: v })}
        title="Where each camera's picture lands on its screens: the lens's frame, the overscan band, the picture's edge" />
      <Toggle label="Stage eyes" checked={o.eyes} onChange={(v) => vpStore.setOverlays({ eyes: v })}
        title="The fixed viewpoints the outside picture is drawn from" />
      <Toggle label="Latency ghost (with Health open)" checked={o.ghost} onChange={(v) => vpStore.setOverlays({ ghost: v })}
        title="The camera as it was one delay ago — the gap is what overscan has to cover" />
    </section>
  );
}

// ── Inspector: the selected camera ──────────────────────────────────────────────────────────────
const AXES: { v: VpAxes; label: string }[] = [
  { v: 'mars', label: 'VIVE Mars (default)' },
  { v: 'freed-zup', label: 'FreeD, Z up' },
  { v: 'unreal', label: 'Unreal (Z up, cm)' },
  { v: 'custom', label: 'Custom' },
];

function Vec3Field({ label, value, step, onChange }: { label: string; value: [number, number, number]; step: number; onChange: (v: [number, number, number]) => void }): React.ReactElement {
  return (
    <div className="space-y-1">
      <div className="text-mini uppercase text-fg-2">{label}</div>
      {(['X', 'Y', 'Z'] as const).map((ax, i) => (
        <NumberField key={ax} label={`${ax} (m)`} value={value[i]} step={step}
          onChange={(n) => { const v = [...value] as [number, number, number]; v[i] = n; onChange(v); }} />
      ))}
    </div>
  );
}

function RotField({ label, value, onChange }: { label: string; value: [number, number, number, number]; onChange: (q: [number, number, number, number]) => void }): React.ReactElement {
  const ptr = panTiltRollFromQuat(value);
  const names = ['Pan', 'Tilt', 'Roll'] as const;
  return (
    <div className="space-y-1">
      <div className="text-mini uppercase text-fg-2">{label}</div>
      {names.map((n, i) => (
        <NumberField key={n} label={`${n} (°)`} value={Math.round(ptr[i] * 100) / 100} step={0.5}
          onChange={(deg) => { const e = [...ptr]; e[i] = deg; onChange(quatFromPanTiltRoll(e[0], e[1], e[2])); }} />
      ))}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }): React.ReactElement {
  return (
    <div className="flex flex-col">
      <span className="text-micro text-fg-3">{label}</span>
      <span className="font-mono text-xs text-fg-1">{value}</span>
    </div>
  );
}

function LiveReadout({ cam }: { cam: TrackedCamera }): React.ReactElement {
  if (isFixed(cam)) {
    return (
      <div className="flex items-center gap-2 text-mini">
        <StatusDot cam={cam} />
        <span className="text-fg-1">Fixed — no tracker</span>
        <span className="text-fg-3">placed by its stage offset below</span>
      </div>
    );
  }
  const p = vpStore.pose(cam.id);
  const stale = vpStore.isStale(p);
  if (!p) return <div className="text-mini text-fg-2">Nothing received yet on UDP port {portOf(cam)}.</div>;
  const [pan, tilt, roll] = panTiltRollFromQuat(p.quat);
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 text-mini">
        <StatusDot cam={cam} />
        <span className={stale ? 'text-warn' : 'text-fg-1'}>{stale ? 'Stale' : 'Receiving'}</span>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <Stat label="Rate" value={`${f1(p.hz)} Hz`} />
        <Stat label="Age" value={`${Math.round(p.ageMs)} ms`} />
        <Stat label="Bad packets" value={String(p.bad)} />
        <Stat label="X" value={f3(p.pos[0])} />
        <Stat label="Y" value={f3(p.pos[1])} />
        <Stat label="Z" value={f3(p.pos[2])} />
        <Stat label="Pan °" value={f1(pan)} />
        <Stat label="Tilt °" value={f1(tilt)} />
        <Stat label="Roll °" value={f1(roll)} />
      </div>
      {p.raw && (
        <div className="text-micro text-fg-3 font-mono">raw pan {f1(p.raw.pan)} tilt {f1(p.raw.tilt)} roll {f1(p.raw.roll)} · x {f3(p.raw.x)} y {f3(p.raw.y)} z {f3(p.raw.z)}
          {typeof p.zoom === 'number' ? ` · zoom ${p.zoom}` : ''}{typeof p.focus === 'number' ? ` · focus ${p.focus}` : ''}</div>
      )}
    </div>
  );
}

/** UX1 §8: the FreeD camera-id byte as a choice, not a number with a magic −1. Rover ids 1–3 (VIVE Mars); a project
 *  that already names another id keeps it as an extra option rather than silently losing it. */
function FreedIdSelect({ value, onChange }: { value: number | undefined; onChange: (v: number | undefined) => void }): React.ReactElement {
  const ids = [1, 2, 3];
  if (typeof value === 'number' && !ids.includes(value)) ids.push(value);
  return (
    <Field label="FreeD camera">
      <Select value={value === undefined ? 'any' : String(value)} {...helpTip('vp.freed-id')}
        onChange={(e) => onChange(e.target.value === 'any' ? undefined : Number(e.target.value))}>
        <option value="any">Any</option>
        {ids.map((n) => <option key={n} value={String(n)}>{n}</option>)}
      </Select>
    </Field>
  );
}

/**
 * UX4 §6: "Set stage origin from tracker now" — Mars's Recenter, in ArtLux terms (vpPlace.stageFromPose): the camera's
 * spot becomes the scene's origin (x = z = 0, same height) and its heading straight ahead. Refused on a stale pose (live
 * truth). The vp document is not in undo, so the previous origin is offered back until the camera changes.
 */
function SetOriginFromTracker({ cam }: { cam: TrackedCamera }): React.ReactElement {
  const toast = useToast();
  const [prev, setPrev] = React.useState<{ id: string; stage: TrackedCamera['stage'] } | null>(null);
  const set = (): void => {
    const p = vpStore.pose(cam.id);
    if (!p || vpStore.isStale(p)) { toast.warn(`${cam.name} is not receiving tracking`, 'The live position is what becomes the origin — start the tracker, then try again.'); return; }
    setPrev({ id: cam.id, stage: cam.stage });
    vpStore.setDoc(patchCamera(vpStore.doc(), cam.id, { stage: stageFromPose(cam, p.pos, p.quat) }));
    toast.success('Stage origin set', `${cam.name} is now at the scene's origin, looking straight ahead (−Z).`);
  };
  return (
    <div className="space-y-1">
      <Button size="sm" onClick={set} {...helpTip('vp.set-origin')}>Set stage origin from tracker now</Button>
      <div className="text-micro text-fg-3">Stand the camera on the stage's origin mark, facing the screens, hold it still, then press.</div>
      {prev?.id === cam.id && (
        <button type="button" className="text-micro text-accent hover:underline" onClick={() => { vpStore.setDoc(patchCamera(vpStore.doc(), cam.id, { stage: prev.stage })); setPrev(null); }}>
          Restore the previous origin
        </button>
      )}
    </div>
  );
}

/** UX1 §8: a FIXED camera placed where a tracked camera is NOW — its live pose (stage ∘ nodal already applied by the
 *  engine) becomes the eye's stage offset, with the nodal offset reset, so the eye's rest pose IS that pose. Live truth:
 *  refused, with a toast, when the chosen camera is not receiving (a stale pose is exactly the one not to copy). */
function PlaceAtCamera({ cam }: { cam: TrackedCamera }): React.ReactElement | null {
  const toast = useToast();
  const tracked = vpStore.doc().cameras.filter((c) => !isFixed(c));
  const [from, setFrom] = React.useState<string>('');
  if (!tracked.length) return <div className="text-micro text-fg-3">Add a tracked camera to place this eye where it stands.</div>;
  const src = tracked.find((c) => c.id === from) ?? tracked[0];
  const place = (): void => {
    const p = vpStore.pose(src.id);
    if (!p || vpStore.isStale(p)) { toast.warn(`${src.name} is not receiving tracking`, 'Its live position is what gets copied — start the tracker, then place again.'); return; }
    vpStore.setDoc(patchCamera(vpStore.doc(), cam.id, { stage: { t: [...p.pos], r: [...p.quat], scale: 1 }, nodal: { t: [0, 0, 0], r: [0, 0, 0, 1] } }));
    toast.success(`${cam.name} placed at ${src.name}`);
  };
  return (
    <div className="space-y-1">
      {tracked.length > 1 && (
        <Field label="From">
          <Select value={src.id} onChange={(e) => setFrom(e.target.value)}>
            {tracked.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </Field>
      )}
      <Button size="sm" onClick={place} {...helpTip('vp.place-at-camera')}>Place at {src.name}’s current position</Button>
    </div>
  );
}

const SectionHead = ({ children }: { children: React.ReactNode }): React.ReactElement => <div className="text-mini uppercase text-fg-2">{children}</div>;

// UX1 §4: the camera inspector, grouped Live · Source · Lens · Placement · Timing. Units on every number (m / mm / ° /
// % / ms / Hz). The house NumberField has no drag-to-scrub, so none is added here (one numeric control app-wide).
export const VpCameraInspector = memo(function VpCameraInspector(_props: PanelProps) {
  useVp();
  // UX3: a selected Stage takes the inspector (one inspector, selection-driven — plans/vp-ux.md §4).
  if (vpStore.isShoot()) return <VpShootLock />;   // UX6: setup is out of reach while shooting
  const stageId = vpStore.selectedStageId();
  if (stageId) return <VpStageInspector id={stageId} />;
  return <CameraInspector />;
});

const CameraInspector = memo(function CameraInspector() {
  useVp();
  const vp = vpStore.doc();
  const cam = vp.cameras.find((c) => c.id === vpStore.selectedId()) ?? vp.cameras[0];
  if (!cam) return <div className="p-2 text-mini text-fg-2">Add a tracked camera to edit it here.</div>;
  const patch = (p: Partial<TrackedCamera>): void => vpStore.setDoc(patchCamera(vpStore.doc(), cam.id, p));
  const fixed = isFixed(cam);
  const src = cam.source.kind === 'freed' ? cam.source : { kind: 'freed' as const, port: portOf(cam) ?? DEFAULT_FREED_PORT };
  return (
    <div className="flex flex-col gap-3 p-2">
      {/* UX3: the stage eye a Stage made — the badge, and the way back to the Stage. */}
      {managedBy(vp, cam.id) && (
        <div className="text-micro text-fg-2 bg-surface-2 border border-line-1 rounded px-2 py-1">
          Managed by <button type="button" className="text-accent hover:underline" onClick={() => vpStore.selectStage(managedBy(vp, cam.id)!.id)}>{managedBy(vp, cam.id)!.name}</button> — its stage eye. Place and aim it here; the Stage removes it when you leave the stage eye.
        </div>
      )}
      <section className="space-y-1">
        <SectionHead>Live</SectionHead>
        <LiveReadout cam={cam} />
        <button type="button" className="text-micro text-accent hover:underline" onClick={() => vpStore.openHealth()} {...helpTip('vp.health')}>Open VP Health (graphs)</button>
      </section>

      <section className="space-y-1">
        <SectionHead>Source</SectionHead>
        <Field label="Name">
          <input className="w-full bg-surface-2 border border-line-1 rounded px-1 text-xs text-fg-1" value={cam.name}
            onChange={(e) => patch({ name: e.target.value })} />
        </Field>
        {/* VP3-3: a FIXED camera is a "stage eye" with no tracker — the viewpoint the outer frustum is projected from. */}
        <Field label="Source">
          <Select value={fixed ? 'fixed' : 'freed'} {...helpTip('vp.source')}
            onChange={(e) => patch({ source: e.target.value === 'fixed' ? { kind: 'fixed' } : src })}>
            <option value="freed">FreeD tracker</option>
            <option value="fixed">Fixed stage eye (no tracker)</option>
          </Select>
        </Field>
        {!fixed && (
          <>
            <NumberField label="UDP port" value={src.port} step={1} min={1} max={65535}
              onChange={(n) => patch({ source: { ...src, port: Math.round(n) } })} />
            <FreedIdSelect value={src.cameraId} onChange={(v) => patch({ source: { ...src, cameraId: v } })} />
            <Field label="Axes">
              <Select value={cam.axes} onChange={(e) => patch({ axes: e.target.value as VpAxes })} {...helpTip('vp.axes')}>
                {AXES.map((a) => <option key={a.v} value={a.v}>{a.label}</option>)}
              </Select>
            </Field>
          </>
        )}
      </section>

      <section className="space-y-1">
        <SectionHead>Lens (fixed — no encoders yet)</SectionHead>
        <NumberField label="Horizontal FOV (°)" value={cam.fovDeg} step={0.5} min={1} max={170} onChange={(n) => patch({ fovDeg: n })} />
        <NumberField label="Sensor width (mm)" value={cam.sensor.widthMm} step={0.1} min={1} onChange={(n) => patch({ sensor: { ...cam.sensor, widthMm: n } })} />
        <NumberField label="Sensor height (mm)" value={cam.sensor.heightMm} step={0.1} min={1} onChange={(n) => patch({ sensor: { ...cam.sensor, heightMm: n } })} />
        {/* VP3-3 (plan §5.2): the inner frustum drawn wider than the lens, so a fast pan's lag does not show its edge. */}
        <NumberField label="Overscan (%)" value={Math.round((cam.overscan ?? 0) * 1000) / 10} step={1} min={0} max={100}
          onChange={(n) => patch({ overscan: Math.max(0, Math.min(100, n)) / 100 })} />
        <div className="text-micro text-fg-3">10–20 % hides the inner frustum's lag on a fast pan; it costs resolution in the camera's view.</div>
        <div className="text-micro text-fg-3">
          {/* VP3-1: where this camera's view is projected (a venue model's mapping set to this camera). */}
          Projected onto: {vpStore.followers(cam.id).length ? vpStore.followers(cam.id).join(', ') : 'nothing yet — project a screen model from this camera'}
        </div>
        <div className="text-micro text-fg-3">
          {/* VP3-2: the Virtual camera surfaces that show the world from this camera. */}
          Shown on: {vpStore.viewers(cam.id).length ? vpStore.viewers(cam.id).join(', ') : 'no surface yet — make a surface a Virtual camera source for this camera'}
        </div>
      </section>

      <section className="space-y-3">
        <SectionHead>Placement</SectionHead>
        {fixed && <PlaceAtCamera cam={cam} />}
        {!fixed && <SetOriginFromTracker cam={cam} />}
        {/* UX4 §6: the handle in the 3D view — on a stage eye itself, on a tracked camera's stage origin. */}
        <Field label="3D handle">
          <div {...helpTip('vp.handle')}><Segmented<vpStore.VpGizmo> value={vpStore.gizmoMode()} onChange={(m) => vpStore.setGizmoMode(m)}
            options={[
              { value: 'move', label: 'Move', title: fixed ? 'Drag the eye in the 3D view' : 'Drag the stage origin in the 3D view — the whole tracked space moves with it' },
              { value: 'rotate', label: 'Turn', title: fixed ? 'Aim the eye in the 3D view' : 'Turn the tracked space about the vertical' },
              { value: 'off', label: 'Off', title: 'No handle in the 3D view' },
            ]} /></div>
        </Field>
        <div className="text-micro text-fg-3">{fixed ? 'Stage origin → scene places and aims this eye.' : 'Stage origin → scene: where the tracker’s origin sits in the 3D scene.'}</div>
        <Vec3Field label="Stage offset" value={cam.stage.t} step={0.01} onChange={(t) => patch({ stage: { ...cam.stage, t } })} />
        <RotField label="Stage rotation" value={cam.stage.r} onChange={(r) => patch({ stage: { ...cam.stage, r } })} />
        <NumberField label="Stage scale (×)" value={cam.stage.scale} step={0.01} min={0.001} onChange={(n) => patch({ stage: { ...cam.stage, scale: n } })} />
        <Vec3Field label="Tracker → lens offset" value={cam.nodal.t} step={0.001} onChange={(t) => patch({ nodal: { ...cam.nodal, t } })} />
        <RotField label="Tracker → lens rotation" value={cam.nodal.r} onChange={(r) => patch({ nodal: { ...cam.nodal, r } })} />
      </section>

      {!fixed && <section className="space-y-1">
        <SectionHead>Timing</SectionHead>
        <NumberField label="Delay (ms)" value={cam.delayMs} step={1} min={0} max={500} onChange={(n) => patch({ delayMs: n })} />
        {/* VP4 §5.4 + UX1 §8: THE one Measure delay door (the measured result is shown, applied only on Apply). */}
        <MeasureDelay cam={cam} />
        <NumberField label="Predict (ms)" value={cam.predictMs} step={1} min={0} max={200} onChange={(n) => patch({ predictMs: n })} />
        <Field label="Filter">
          <Select value={cam.filter.kind} onChange={(e) => patch({ filter: { ...cam.filter, kind: e.target.value === 'one-euro' ? 'one-euro' : 'none' } })} {...helpTip('vp.filter')}>
            <option value="none">None</option>
            <option value="one-euro">One-euro</option>
          </Select>
        </Field>
        {cam.filter.kind === 'one-euro' && (
          <>
            <NumberField label="Min cutoff (Hz)" value={cam.filter.minCutoff} step={0.1} min={0.01} onChange={(n) => patch({ filter: { ...cam.filter, minCutoff: n } })} />
            <NumberField label="Beta (×)" value={cam.filter.beta} step={0.001} min={0} onChange={(n) => patch({ filter: { ...cam.filter, beta: n } })} />
          </>
        )}
      </section>}

      <div className="flex justify-end">
        <IconButton title="Remove camera" onClick={() => { vpStore.setDoc(removeCamera(vpStore.doc(), cam.id)); vpStore.select(null); }}>
          <Trash2 size={14} />
        </IconButton>
      </div>
    </div>
  );
});
