// G1-3 (plans/engine-g-gaussian-splats.md) — THE SCANNED VENUE'S CARD: putting a Gaussian-splat scan where it belongs.
//   · Level to floor — the scan's floor found in its preview (splatPlace.findFloor) and turned level at y = 0;
//   · Pick floor — the owner's ask (2026-12-02: "align visually on the 3D view like in LichtFeld Studio", the 3-point
//     floor chosen): three clicks on the floor, a dot where each lands, and the plane through them levelled at y = 0
//     (SuperSplat's Align to Grid; splatPlace.floorFromPoints) — "up" is the side the scan is on, Flip turns it over;
//   · Crop — a box in the scan's own coordinates: what is outside (floaters, sky, the car park) is not drawn, in the
//     engine (culled before the sort) or the editor's preview; Fit puts it round the bulk of the scan;
//   · Scale by two points — click two points on the scan, type the real distance;
//   · Align to the venue — click a point on the scan, then the same point on a venue model, three times (or more): the
//     move + turn + scale that best fits them (splatPlace.similarity), with how far off the clicks still are.
// Each is ONE undo step. Picks go through services/pointPick.ts: while a tool asks, a click on the scan / a venue model
// is the answer, not a selection. The tools work on the EDITOR's 3D view (its preview points, its clicks): in a panel
// moved to its own window the card says so rather than waiting for a click that window cannot see.
import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { modelScaleXYZ, isMeshModel, SPLAT_LOOK_DEFAULTS, type SceneModel, type SplatPrepared } from '../../../../shared/protocol';
import { useEditorActions, useEditorPick } from '../../state/EditorStore';
import { VectorField } from '../../components/ui/VectorField';
import { pointPick, splatPreviews, pickMarks, type Picked } from '../../services/pointPick';
import { findFloor, floorFromPoints, levelPose, robustBounds, similarity, eulerXYZ, type V3, type Floor } from '../../services/splatPlace';
import { isPanelWindow } from '../../services/windowRole';

const btn = 'px-2 py-0.5 rounded-sm bg-surface-2 border border-line-1 text-fg-2 hover:text-fg-1 text-micro disabled:opacity-40';
const primary = 'px-2 py-0.5 rounded-sm bg-accent text-black hover:bg-accent-hover text-micro disabled:opacity-40';
const head = 'text-micro font-bold uppercase tracking-wider text-fg-3 pt-1';
const dist = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const fmtM = (v: number) => (v >= 10 ? v.toFixed(2) : v.toFixed(3));

export const ScanTools: React.FC<{ model: SceneModel }> = ({ model: m }) => {
  const remote = /^https?:\/\//i.test(m.path);
  const a = useEditorActions();
  const { scene3D } = useEditorPick('scene3D');
  const ask = useSyncExternalStore(pointPick.subscribe, pointPick.current);
  const [info, setInfo] = useState<SplatPrepared | null>(null);
  const [msg, setMsg] = useState('');
  const [measure, setMeasure] = useState<Picked[]>([]);
  const [real, setReal] = useState('');
  const [pairs, setPairs] = useState<{ scan: Picked; venue?: Picked }[] | null>(null);
  // The floor last levelled by three clicks — kept so Flip can turn the same plane over.
  const [picked, setPicked] = useState<{ pts: [V3, V3, V3]; flip: boolean } | null>(null);
  useEffect(() => { let alive = true; void window.artlux?.prepareSplat?.(m.path).then((r) => { if (alive && r) setInfo(r); }); return () => { alive = false; }; }, [m.path]);
  // A tool's pick never outlives its card (another model selected, the panel closed).
  useEffect(() => () => { pointPick.stop(); pickMarks.clear(); }, [m.id]);

  const s = modelScaleXYZ(m)[0];
  const pts = () => splatPreviews.get(m.id);
  const elsewhere = isPanelWindow();
  const loading = () => setMsg(elsewhere ? 'These tools work on the editor’s 3D view — use this card in the editor window.' : 'The scan is still loading.');
  const crop = m.splat?.crop;
  const venues = (scene3D.models ?? []).filter((x) => isMeshModel(x) && x.visible && x.path);

  const level = () => {
    const p = pts();
    if (!p) { loading(); return; }
    const f = findFloor(p);
    if (!f) { setMsg('No floor found — no flat part holds enough of the scan. Turn it with the gizmo instead.'); return; }
    const pose = levelPose(f, s, { x: m.position.x, z: m.position.z });
    a.recordHistory();
    a.updateModel(m.id, { rotation: { x: pose.rotation[0], y: pose.rotation[1], z: pose.rotation[2] }, position: { x: pose.position[0], y: pose.position[1], z: pose.position[2] } });
    setMsg(`Levelled on a flat part holding ${Math.round(f.share * 100)} % of the scan.`);
  };
  const setCrop = (c: NonNullable<NonNullable<SceneModel['splat']>['crop']>, record = true) => {
    if (record) a.recordHistory();
    a.updateModel(m.id, { splat: { ...m.splat, crop: c } });
  };
  // G4-1: the scan's look — each change one undo step (a slider records once, on release).
  const setLook = (p: Partial<NonNullable<SceneModel['splat']>>, record = true) => {
    if (record) a.recordHistory();
    a.updateModel(m.id, { splat: { ...m.splat, ...p } });
  };
  const look = m.splat?.look ?? SPLAT_LOOK_DEFAULTS.look;
  const house = m.splat?.house ?? SPLAT_LOOK_DEFAULTS.house;
  const exposure = m.splat?.exposure ?? SPLAT_LOOK_DEFAULTS.exposure;
  const shine = m.splat?.shine ?? SPLAT_LOOK_DEFAULTS.shine;
  const fitCrop = () => {
    const p = pts();
    if (!p) { loading(); return; }
    // Round the bulk of the scan (1st–99th percentile on each axis), a margin of 5 % each side.
    const b = robustBounds(p, 0.01, 0.99);
    const pad = [0, 1, 2].map((k) => 0.05 * (b.max[k] - b.min[k]));
    setCrop({ on: true, min: [0, 1, 2].map((k) => b.min[k] - pad[k]) as V3, max: [0, 1, 2].map((k) => b.max[k] + pad[k]) as V3 });
  };
  const pickScan = (prompt: string, then: (p: Picked) => void) => pointPick.start({ want: 'splat', modelId: m.id, prompt, onPick: then });

  // PICK FLOOR: three clicks (each leaves a dot), then the plane through them is levelled — one undo step.
  const levelOn = (three: [V3, V3, V3], flip: boolean) => {
    const f: Floor | null = floorFromPoints(three[0], three[1], three[2], pts(), flip);
    if (!f) { setMsg('Those three points are on one line — pick three spread across the floor.'); return; }
    const pose = levelPose(f, s, { x: m.position.x, z: m.position.z });
    a.recordHistory();
    a.updateModel(m.id, { rotation: { x: pose.rotation[0], y: pose.rotation[1], z: pose.rotation[2] }, position: { x: pose.position[0], y: pose.position[1], z: pose.position[2] } });
    setPicked({ pts: three, flip });
    setMsg(flip ? 'Turned over — the other side of the floor is up now.' : 'Levelled on the three points. Upside down? Flip.');
  };
  const startFloor = () => {
    setMeasure([]); setPairs(null); setPicked(null); setMsg(''); pickMarks.clear();
    const got: Picked[] = [];
    const next = () => pickScan(`Floor point ${got.length + 1} of 3: click the floor — spread the three apart.`, (p) => {
      got.push(p);
      pickMarks.set(got.map((g) => g.world));
      if (got.length < 3) { next(); return; }
      pickMarks.clear();
      levelOn([got[0].local, got[1].local, got[2].local], false);
    });
    next();
  };

  const startMeasure = () => {
    setMeasure([]); setPairs(null); setMsg('');
    pickMarks.clear();
    pickScan('Click the first point on the scan.', (p1) => { setMeasure([p1]); pickMarks.set([p1.world]); pickScan('Click the second point on the scan.', (p2) => { setMeasure([p1, p2]); pickMarks.set([p1.world, p2.world]); }); });
  };
  const measured = measure.length === 2 ? dist(measure[0].world, measure[1].world) : 0;
  const applyScale = () => {
    const want = parseFloat(real);
    if (!(want > 0) || !(measured > 0)) return;
    const k = s * want / measured;
    a.recordHistory();
    a.updateModel(m.id, { scaleXYZ: [k, k, k], scale: k });
    setMsg(`Scaled ×${(want / measured).toFixed(4)} — those points are now ${fmtM(want)} m apart.`);
    setMeasure([]); setReal(''); pickMarks.clear();
  };

  // Align: scan point, venue point, … — each pick asks for the next.
  const nextAlign = (list: { scan: Picked; venue?: Picked }[]) => {
    setPairs(list);
    pickMarks.set(list.flatMap((p) => (p.venue ? [p.scan.world, p.venue.world] : [p.scan.world])));
    const last = list[list.length - 1];
    if (last && !last.venue) {
      pointPick.start({ want: 'mesh', prompt: `Pair ${list.length}: click the SAME point on the venue model.`, onPick: (v) => nextAlign([...list.slice(0, -1), { scan: last.scan, venue: v }]) });
    } else {
      pickScan(list.length >= 3 ? `Pair ${list.length + 1} (optional): click another point on the scan — or Apply.` : `Pair ${list.length + 1} of 3: click a point on the scan.`,
        (p) => nextAlign([...list, { scan: p }]));
    }
  };
  const done = (pairs ?? []).filter((p) => p.venue);
  const applyAlign = () => {
    const sim = similarity(done.map((p) => p.scan.local), done.map((p) => p.venue!.world));
    if (!sim) { setMsg('Those points do not fix a position: pick three that are not on one line.'); return; }
    const r = eulerXYZ(sim.rotation);
    pointPick.stop();
    a.recordHistory();
    a.updateModel(m.id, { rotation: { x: r[0], y: r[1], z: r[2] }, position: { x: sim.translation[0], y: sim.translation[1], z: sim.translation[2] }, scaleXYZ: [sim.scale, sim.scale, sim.scale], scale: sim.scale });
    setMsg(`Aligned on ${done.length} points — they now land within ${Math.round(sim.rms * 1000)} mm of the venue's (on average).`);
    setPairs(null); pickMarks.clear();
  };
  const cancel = () => { pointPick.stop(); setPairs(null); setMeasure([]); pickMarks.clear(); };

  return (
    <div className="space-y-1.5 text-mini">
      <div className={head}>Scan</div>
      <div className="text-fg-2">
        {info === null ? 'Reading…' : info.ok ? `${info.count.toLocaleString()} splats · ${info.format}${remote ? ' · streamed from its URL' : ''}` : `Not readable: ${(info as { error?: string }).error}`}
      </div>
      {/* G9-1: the prepared scan as one file, to put on a web server (then Add a scan from a URL opens it anywhere). */}
      {info?.ok && !remote && (
        <div className="flex gap-1.5">
          <button className={btn} onClick={() => { void window.artlux?.saveSplatForStreaming?.(m.path, m.name).then((p) => { if (p) setMsg(`Saved ${p.split(/[\\/]/).pop()} — put it on a web server and add it by its URL.`); }); }}
            title="Save this scan as one file to put on a web server — then any machine opens it with Add a scan from a URL">Save for streaming…</button>
        </div>
      )}
      {ask && (
        <div className="flex items-center gap-1.5 rounded px-1.5 py-1 bg-accent/15 border border-accent text-fg-1">
          <span className="flex-1">{ask.prompt}</span>
          <button className={btn} onClick={cancel}>Cancel</button>
        </div>
      )}
      <div className="flex gap-1.5">
        <button className={btn} onClick={startFloor} title="Click three points on the scan's floor; the floor through them is levelled at height 0">Pick floor (3 points)</button>
        {picked && <button className={btn} onClick={() => levelOn(picked.pts, !picked.flip)} title="The floor came out upside down: turn it over">Flip</button>}
      </div>
      <div className="flex gap-1.5">
        <button className={btn} onClick={level} title="Find the scan's floor and turn it level at height 0">Level to floor</button>
        <button className={btn} onClick={startMeasure} title="Click two points on the scan, then type how far apart they really are">Scale by two points</button>
        <button className={btn} onClick={() => { setMeasure([]); setMsg(''); nextAlign([]); }} disabled={!venues.length}
          title={venues.length ? 'Click three points on the scan and the same three on the venue model' : 'Load a venue model to align the scan to'}>Align to venue</button>
      </div>
      {measure.length === 2 && (
        <div className="flex items-center gap-1.5">
          <span className="text-fg-2">Now {fmtM(measured)} m — really</span>
          <input type="number" min={0} step={0.01} value={real} onChange={(e) => setReal(e.target.value)} autoFocus
            className="w-16 bg-surface-0 border border-line-1 rounded px-1 py-0.5 text-right text-fg-1 num text-mini focus:border-accent focus:outline-none" />
          <span className="text-fg-3">m</span>
          <button className={primary} onClick={applyScale} disabled={!(parseFloat(real) > 0)}>Apply</button>
        </div>
      )}
      {pairs && (
        <div className="flex items-center gap-1.5">
          <span className="flex-1 text-fg-2">{done.length} of 3 pairs{done.length > 3 ? ` (+${done.length - 3})` : ''}</span>
          <button className={primary} onClick={applyAlign} disabled={done.length < 3}>Apply</button>
        </div>
      )}
      <label className="flex items-center gap-1.5 text-fg-2">
        <input type="checkbox" checked={!!crop?.on} onChange={(e) => (crop ? setCrop({ ...crop, on: e.target.checked }) : e.target.checked && fitCrop())} />
        Crop to a box
        <button className={`${btn} ml-auto`} onClick={fitCrop} title="Put the box round the bulk of the scan, leaving out stray splats far away">Fit</button>
      </label>
      {crop?.on && (
        <>
          <VectorField label="Box min" unit="m" step={0.1} commit="blur" axes={(['X', 'Y', 'Z'] as const).map((k, i) => ({ key: k, value: crop.min[i],
            onChange: (v: number) => setCrop({ ...crop, min: crop.min.map((x, j) => (j === i ? v : x)) as V3 }) }))} />
          <VectorField label="Box max" unit="m" step={0.1} commit="blur" axes={(['X', 'Y', 'Z'] as const).map((k, i) => ({ key: k, value: crop.max[i],
            onChange: (v: number) => setCrop({ ...crop, max: crop.max.map((x, j) => (j === i ? v : x)) as V3 }) }))} />
        </>
      )}
      {/* G4-1: how the scan looks in the engine window's Rendered look — as captured, or lit by the rig. */}
      <div className={head}>Light</div>
      <div className="flex items-center gap-1.5 text-fg-2" title="Captured: the scan exactly as photographed. Lit by the rig: your heads and screens light it too, over as much of its own light as House keeps">
        <span className="w-16">Look</span>
        <select value={look} onChange={(e) => setLook({ look: e.target.value as 'captured' | 'relit' })}
          className="flex-1 bg-surface-0 border border-line-1 rounded px-1.5 py-0.5 text-fg-1 text-micro focus:border-accent focus:outline-none">
          <option value="relit">Lit by the rig</option>
          <option value="captured">As captured</option>
        </select>
      </div>
      {look === 'relit' && (
        <>
          <label className="flex items-center gap-1.5 text-fg-2" title="How much of the light the scan was captured in it keeps: 1 = as captured, 0 = blackout (only your rig lights it)">
            <span className="w-16">House</span>
            <input type="range" min={0} max={1} step={0.01} value={house} className="flex-1"
              onPointerDown={() => a.recordHistory()} onChange={(e) => setLook({ house: +e.target.value }, false)} />
            <span className="w-8 text-right num">{Math.round(house * 100)}%</span>
          </label>
          <label className="flex items-center gap-1.5 text-fg-2" title="How strongly your rig lights the scan's surfaces: raise it if lit parts look too dark, lower it if they glare">
            <span className="w-16">Exposure</span>
            <input type="range" min={0.1} max={4} step={0.05} value={exposure} className="flex-1"
              onPointerDown={() => a.recordHistory()} onChange={(e) => setLook({ exposure: +e.target.value }, false)} />
            <span className="w-8 text-right num">{exposure.toFixed(2)}</span>
          </label>
          <label className="flex items-center gap-1.5 text-fg-2" title="How glossy the scan's surfaces are to your rig's light: 0 = matte (walls, carpet), higher for a polished floor or paint that should catch the heads">
            <span className="w-16">Shine</span>
            <input type="range" min={0} max={1} step={0.01} value={shine} className="flex-1"
              onPointerDown={() => a.recordHistory()} onChange={(e) => setLook({ shine: +e.target.value }, false)} />
            <span className="w-8 text-right num">{Math.round(shine * 100)}%</span>
          </label>
        </>
      )}
      {msg && <div className="text-fg-2">{msg}</div>}
    </div>
  );
};
