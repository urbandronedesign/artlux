import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X, Camera, Check, AlertTriangle, Loader2, ChevronLeft, ChevronRight, Aperture, MonitorUp, Crosshair } from 'lucide-react';
import type { MainToProjector } from '@/projector/bridge'; // host bridge type — transitional seam (props still App-driven)
import { withoutVpWorld } from '@/services/vpSource'; // VP3-2 / UX1 §8: the calibration picture is the PHYSICAL venue only — never the virtual world
import type { ProjectorCalibration, ProjectorOutput, Scene3D } from '../../../shared/protocol';
import * as cam from './calibCapture';
import * as calibHost from './calibHost';
import { WizardRoot, WizardColumn, WizardView } from './wizardLayout';
import { SolveFailedNote } from './SolveFailedNote';
import * as calibWorkspace from './calibWorkspace';
import * as ctl from './calibController';
import { defaultBoardConfig, type BoardConfig } from './calibController';
import * as calibNative from './calibNative';
import { CameraViewport, type CameraViewportHandle } from './calib/CameraViewport';
import { CameraParamsPanel } from './calib/CameraParamsPanel';
import type { MeshLook } from './ProjectorScene';
import { reproject } from './cvCamera';

interface Props {
  surfaceId: string;
  surfaceName: string;
  output: ProjectorOutput | undefined;
  scene3D: Scene3D;
  live: boolean;        // projector output is enabled + on a connected display
  hasModel: boolean;    // a visible venue mesh is loaded (needed for the pose step)
  // Mutations/IO (sendToProjector, storeCalibration, setUseCalibration) go through ctx.host via
  // ./calibHost, and the pose-pairing logic (poseModeChange/clearPoses) via ./calibWorkspace — not
  // props. The remaining props are reactive data + the App-owned 3D/camera workspace.
  onSetCalibPickMode: (on: boolean) => void;
  onSwitchFlow?: (flow: 'board' | 'auto' | 'manual') => void; // board (this) ↔ auto-align ↔ manual point-pick
  onClose: () => void;
}

type Step = 'prereq' | 'camera' | 'intrinsics' | 'pose' | 'verify';
const STEPS: { id: Step; label: string }[] = [
  { id: 'prereq', label: 'Setup' },
  { id: 'camera', label: 'Camera' },
  { id: 'intrinsics', label: 'Lens' },
  { id: 'pose', label: 'Pose' },
  { id: 'verify', label: 'Verify' },
];

// RMS quality bands (px) → color + label.
const intrinsicsBand = (r: number) => (r < 1 ? 'ok' : r < 2 ? 'warn' : 'danger');
const poseBand = (r: number) => (r < 2 ? 'ok' : r < 5 ? 'warn' : 'danger');
const bandColor = { ok: 'text-ok', warn: 'text-warn', danger: 'text-danger' } as const;

const numCls = 'w-14 bg-surface-0 border border-line-1 rounded px-1 py-0.5 text-right text-fg-1 num text-mini focus:border-accent focus:outline-none';

// Map a getUserMedia failure to actionable text.
const camErrorMsg = (e: unknown): string => {
  switch ((e as DOMException)?.name) {
    case 'NotAllowedError': return 'Camera blocked. Windows → Settings → Privacy & security → Camera: turn on “Camera access” and “Let desktop apps access your camera”, then restart the app.';
    case 'NotReadableError': return 'Camera is busy — another app (Teams/Zoom/OBS/Camera) is using it. Close it and retry.';
    case 'NotFoundError': return 'No camera found. Plug one in and click Restart.';
    case 'OverconstrainedError': return 'This camera doesn’t support the requested mode — pick a different device.';
    default: return (e as Error)?.message || String(e);
  }
};

type Detect = { found: true; corners: number[]; w: number; h: number } | { found: false };

// Professional guided calibration wizard (replaces the tabbed CalibPanel). A left rail of steps that
// reuses the calibration backend (calibController + calibCapture) and the App calibration handlers; the
// pose step picks directly on the embedded Simulator3D (right split pane).
export const CalibWizard: React.FC<Props> = (props) => {
  const { surfaceId, surfaceName, output, scene3D, live, hasModel,
    onSetCalibPickMode, onSwitchFlow, onClose } = props;
  // Write path via host-services (see ./calibHost); pose pairing via ./calibWorkspace. Same names as
  // the former props → call sites unchanged.
  const sendToProjector = calibHost.sendToProjector;
  const onStoreCalibration = calibHost.storeCalibration;
  const onSetUseCalibration = calibHost.setUseCalibration;
  const onPoseModeChange = (_surfaceId: string, on: boolean) => calibWorkspace.poseModeChange(on);
  const onClearPoses = (sid: string) => calibWorkspace.clearPoses(sid);

  const [step, setStep] = useState<Step>('prereq');
  const [addonOk, setAddonOk] = useState<boolean | null>(null);
  const [devices, setDevices] = useState<cam.CameraDevice[]>([]);
  const [deviceId, setDeviceId] = useState('');
  const [camSource, setCamSource] = useState<cam.CaptureSource>('browser');
  const [camIndex, setCamIndex] = useState(0); // native (OpenCV/DShow) device index
  const [camOn, setCamOn] = useState(false);
  const [cfg, setCfg] = useState<BoardConfig>(defaultBoardConfig());
  const [poses, setPoses] = useState(0);
  const [coverage, setCoverage] = useState<{ cx: number; cy: number; areaFrac: number }[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const [detect, setDetect] = useState<Detect>({ found: false });
  const [testProj, setTestProj] = useState(false);
  const [meshLook, setMeshLook] = useState<MeshLook>('shaded'); // verify look (see ProjectorScene)
  const [camError, setCamError] = useState<string | null>(null);
  const [camBlank, setCamBlank] = useState(false); // camera opened but frames are all-black (contended/replug)
  const [camMode, setCamMode] = useState({ w: 1280, h: 720, fps: 60 }); // requested capture mode (resolution/fps)
  const [camSession, setCamSession] = useState(0); // bumped on each (re)start → CameraParamsPanel re-seeds
  const viewportRef = useRef<CameraViewportHandle | null>(null);
  const blankCount = useRef(0);

  const cal = output?.calibration;
  const hasIntrinsics = cal?.intrinsicsRms != null;
  const poseSolved = cal?.poseRms != null;
  const poseCount = cal?.posePicks?.length ?? 0;
  const addLog = (s: string) => setLog((l) => [s, ...l].slice(0, 6));

  // Load the venue mesh without leaving the calibration context. The pose step cannot be done without
  // one, and the only way to get one used to be another workspace — see Scene3DService.addModel.
  const [addingModel, setAddingModel] = useState(false);
  const addVenueModel = async () => {
    setAddingModel(true);
    try {
      const id = await calibHost.addVenueModel();
      addLog(id ? '✓ venue model added' : 'no model chosen');
    } catch (e) {
      addLog(`✗ could not load the model: ${(e as Error).message}`);
    } finally { setAddingModel(false); }
  };
  const send = (m: MainToProjector) => sendToProjector(surfaceId, m);
  const showWhite = () => send({ t: 'calibPattern', kind: 'white', index: -1 });

  // Mount: start the SL session, check the addon + cameras, force the split on (3D visible). Cleanup.
  useEffect(() => {
    ctl.begin(surfaceId, (m) => sendToProjector(surfaceId, m));
    calibNative.calibAvailable().then((v) => setAddonOk(!!v)).catch(() => setAddonOk(false));
    primeDevices();
    return () => { ctl.end(); cam.stop(); onSetCalibPickMode(false); onPoseModeChange(surfaceId, false); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [surfaceId]);

  // Populate real camera labels (a one-shot getUserMedia unlocks them; permission is already granted
  // so there's no prompt), then auto-pick a usable physical camera — skipping IR + virtual cams
  // (e.g. an NDI Webcam shows black with no source) which would otherwise be the silent default.
  const primeDevices = async () => {
    try { (await navigator.mediaDevices.getUserMedia({ video: true })).getTracks().forEach(t => t.stop()); } catch { /* Start surfaces the real error */ }
    let ds: cam.CameraDevice[] = [];
    try { ds = await cam.enumerate(); setDevices(ds); } catch { /* ignore */ }
    setDeviceId(prev => {
      if (prev) return prev;
      const pref = ds.find(d => !/\b(ir|infrared|ndi|virtual|obs)\b/i.test(d.label)) ?? ds[0];
      return pref?.deviceId ?? '';
    });
  };

  // Drive projector + scene modes per step.
  useEffect(() => {
    if (step === 'camera' || step === 'intrinsics') {
      send({ t: 'calib', mode: 'pattern' }); showWhite();
      onSetCalibPickMode(false); onPoseModeChange(surfaceId, false);
    } else if (step === 'pose') {
      send({ t: 'calib', mode: 'crosshair' });
      onSetCalibPickMode(true); onPoseModeChange(surfaceId, true);
    } else if (step === 'verify') {
      onSetCalibPickMode(false); onPoseModeChange(surfaceId, false);
      if (testProj && cal) { send({ t: 'scene', scene3D: withoutVpWorld(scene3D) }); send({ t: 'calib', mode: 'render', calibration: cal, meshLook }); }
      else send({ t: 'calib', mode: 'idle' });
    } else { // prereq — show a white field so the operator can confirm the output window is alive + targeted
      send({ t: 'calib', mode: 'pattern' }); showWhite();
      onSetCalibPickMode(false); onPoseModeChange(surfaceId, false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, testProj, meshLook]);

  // Numbered preview of the placed pose picks ON the projection (same as the manual flow) — pushed
  // whenever they change while the crosshair is up, so the operator sees which physical features are
  // already anchored.
  useEffect(() => {
    if (step !== 'pose') return;
    const picks = cal?.posePicks ?? [];
    // Leader lines here too: the board flow's pose step places the same correspondences, so a bad
    // pair is worth seeing on the object rather than only in the RMS badge.
    const predicted = picks.map((p) => (cal?.poseRms != null
      ? reproject(cal.intrinsics, cal.distortion ?? [0, 0, 0, 0, 0], cal.rotation, cal.translation as [number, number, number], p.world)
      : null));
    send({ t: 'calib', mode: 'crosshair', points: picks.map((p) => p.pixel), predicted });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, cal?.posePicks, cal?.poseRms]);

  // Live RGB preview + board-detect overlay (camera/intrinsics steps, paused during a capture). Both
  // sources grab colour → the big viewport (left). Board detection runs throttled (~3 Hz) on the luma
  // derived from the same frame, so colour costs no extra camera read.
  useEffect(() => {
    if ((step !== 'camera' && step !== 'intrinsics') || !camOn || busy) return;
    let alive = true;
    let timer = 0;
    let lastDetect = 0;
    const loop = async () => {
      if (!alive) return;
      const c = await cam.grabColor();
      if (!alive) { return; }
      if (c) {
        viewportRef.current?.paint(c);
        const g = cam.toGray(c);
        // Detect an all-black frame: the device opened but delivers no image — almost always another
        // app (Teams / NDI Webcam / OBS) holding it, or a USB hiccup. Flag it after a few in a row so
        // the operator gets a real reason instead of a silent black preview. (Strided max ≈ free.)
        let mx = 0;
        for (let i = 0; i < g.data.length; i += 97) { if (g.data[i] > mx) { mx = g.data[i]; if (mx > 8) break; } }
        blankCount.current = mx <= 8 ? blankCount.current + 1 : 0;
        if (alive) setCamBlank(blankCount.current >= 6); // setState bails out when unchanged → no churn
        const now = performance.now();
        if (now - lastDetect > 330) {
          lastDetect = now;
          const d = await calibNative.calibDetectBoard(g.data.buffer as ArrayBuffer, g.w, g.h, cfg.cols, cfg.rows);
          if (alive) setDetect(d && d.found ? { found: true, corners: d.corners, w: g.w, h: g.h } : { found: false });
        }
      }
      if (alive) timer = window.setTimeout(loop, 60);
    };
    timer = window.setTimeout(loop, 0);
    return () => { alive = false; window.clearTimeout(timer); };
  }, [step, camOn, busy, cfg.cols, cfg.rows]);

  const startCam = async (mode = camMode) => {
    try {
      setBusy('Starting camera…'); setCamError(null); setCamBlank(false); blankCount.current = 0;
      if (camSource === 'native') {
        await cam.start({ source: 'native', index: camIndex, width: mode.w, height: mode.h, fps: mode.fps, fourcc: 'MJPG' });
      } else {
        await cam.start({ source: 'browser', deviceId: deviceId || undefined, width: mode.w, height: mode.h, fps: mode.fps });
        setDevices(await cam.enumerate());
      }
      setCamOn(true); setCamSession((s) => s + 1);
      const d = cam.dims(); addLog(`camera ${d.w}×${d.h}${camSource === 'native' ? ` (OpenCV #${camIndex})` : ''}`);
    } catch (e) {
      const msg = camSource === 'native'
        ? `OpenCV couldn't open camera index ${camIndex}. Try another index (0–5), or the camera is in use.`
        : camErrorMsg(e);
      setCamError(msg); setCamOn(false);
      addLog(`✗ camera: ${(e as Error)?.message ?? (e as DOMException)?.name ?? 'error'}`);
    } finally { setBusy(null); }
  };

  // Re-open the camera at a new resolution / fps (from the params panel).
  const reopenCam = (w: number, h: number, fps: number) => { const mode = { w, h, fps }; setCamMode(mode); if (camOn) void startCam(mode); };

  const capture = async () => {
    setBusy('Capturing — hold the board still…');
    const r = await ctl.capturePose(cfg);
    setBusy(null);
    showWhite();
    if ('reason' in r) { addLog(`✗ ${r.reason}`); return; }
    setPoses(r.poses);
    setCoverage((c) => [...c, r.bbox]);
    addLog(`pose ${r.poses}: ${r.validCorners}/${r.totalCorners} corners`);
  };

  const solveIntrinsics = async () => {
    setBusy('Solving lens…');
    const r = await ctl.solve();
    setBusy(null);
    if ('error' in r) { addLog(`✗ ${r.error}`); return; }
    const raster = ctl.projectorRaster();
    // intrinsicsSource stamps who measured this lens — without it, a board solve on top of a manual
    // one would keep claiming "manual (spec sheet)" in the manual wizard's Verify step.
    onStoreCalibration(surfaceId, { intrinsics: r.k, distortion: r.dist, intrinsicsRms: r.rms, imageSize: [raster.w, raster.h], intrinsicsSource: 'board' });
    addLog(`✓ lens solved — RMS ${r.rms.toFixed(3)} px`);
    // A pose solved under the previous lens (e.g. a manual spec-sheet one) is stale under this one —
    // the picks are kept precisely so the pose can re-solve without re-aiming anything.
    const picks = cal?.posePicks ?? [];
    if (picks.length >= 4) void calibWorkspace.solvePose(surfaceId, picks);
  };

  // --- step gating ---
  const cameraPresent = camSource === 'native' || devices.length > 0 || camOn;
  const gate: Record<Step, { ok: boolean; why: string }> = {
    prereq: { ok: addonOk === true && live && cameraPresent, why: 'Resolve the setup checklist first' },
    camera: { ok: camOn, why: 'Start the camera' },
    intrinsics: { ok: hasIntrinsics && hasModel, why: hasIntrinsics ? 'Load a venue model for the pose step' : 'Solve the lens first' },
    pose: { ok: poseSolved, why: 'Capture ≥4 pose points until the pose solves' },
    verify: { ok: true, why: '' },
  };
  const idx = STEPS.findIndex(s => s.id === step);
  const canNext = gate[step].ok;
  const next = () => { if (idx < STEPS.length - 1) setStep(STEPS[idx + 1].id); };
  const back = () => { if (idx > 0) setStep(STEPS[idx - 1].id); };
  // Save in place too — a calibration must not be lost to a crash before the next manual save.
  // Best-effort: an unsaved (pathless) project returns false and never raises a dialog.
  const finish = () => { onSetUseCalibration(surfaceId, true); void calibHost.saveProject(); onClose(); };

  return (
    // The context's viewport: wizard rail + camera, side by side. The camera used to be PORTALED into a
    // black div App laid over the Stage — the only way to get a big preview next to the 3D scene before
    // there was a workbench to put them in. It renders inline now; the 3D is the context's right pane.
    <WizardRoot>
    <WizardColumn>
      {/* Header */}
      <div className="h-10 px-3 flex items-center justify-between border-b border-line-1 bg-surface-2 shrink-0">
        <span className="text-xs font-semibold text-fg-1 uppercase tracking-wider flex items-center gap-1.5"><Aperture size={14} /> Calibrate — {surfaceName}</span>
        <div className="flex items-center gap-2">
          {onSwitchFlow && (
            <div className="flex items-center rounded border border-line-1 overflow-hidden text-micro">
              <span className="px-1.5 py-0.5 bg-accent/20 text-fg-1">Board</span>
              <button onClick={() => onSwitchFlow('auto')} className="px-1.5 py-0.5 bg-surface-1 text-fg-3 hover:bg-surface-2" title="Switch to markerless camera auto-align">Auto-Align</button>
              <button onClick={() => onSwitchFlow('manual')} className="px-1.5 py-0.5 bg-surface-1 text-fg-3 hover:bg-surface-2" title="Switch to manual point-pick (no board, no camera)">Manual</button>
            </div>
          )}
          <button onClick={onClose} aria-label="Close" title="Close" className="text-fg-2 hover:text-fg-1"><X size={16} /></button>
        </div>
      </div>

      {/* Stepper */}
      <div className="flex items-center px-2 py-2 gap-1 shrink-0 border-b border-line-1">
        {STEPS.map((s, i) => {
          const done = i < idx, cur = i === idx;
          return (
            <React.Fragment key={s.id}>
              <button onClick={() => i <= idx && setStep(s.id)} disabled={i > idx}
                className={`flex items-center gap-1 text-micro ${cur ? 'text-accent' : done ? 'text-fg-2' : 'text-fg-3'}`}>
                <span className={`w-4 h-4 rounded-full grid place-items-center text-micro border ${cur ? 'border-accent text-accent' : done ? 'border-ok text-ok' : 'border-line-2'}`}>
                  {done ? <Check size={10} /> : i + 1}
                </span>
                {s.label}
              </button>
              {i < STEPS.length - 1 && <div className="flex-1 h-px bg-line-1" />}
            </React.Fragment>
          );
        })}
      </div>

      {/* Body */}
      <div className="flex-1 min-h-0 overflow-auto p-3 space-y-3 text-mini">
        {step === 'prereq' && (
          <>
            <p className="text-fg-3 leading-relaxed">This wizard recovers the projector's lens + position so the 3D scene can be projected onto the real surface. You'll need a <b>printed checkerboard</b>, a <b>camera</b>, and a <b>darkened room</b>.</p>
            {onSwitchFlow && (
              <p className="text-fg-3 leading-relaxed">No board or camera? Use the <button onClick={() => onSwitchFlow('manual')} className="text-accent hover:underline no-press">Manual flow</button> — enter the lens specs and pick matching points directly.</p>
            )}
            <PrereqRow ok={addonOk} label="Calibration engine installed">
              {addonOk === false && <span className="text-fg-3">Run <span className="num">npm run build:calib</span> on an OpenCV host.</span>}
            </PrereqRow>
            <PrereqRow ok={live} label="Projector output live">
              {!live && <span className="text-fg-3">Enable this output on a display in the Outputs panel.</span>}
            </PrereqRow>
            <PrereqRow ok={cameraPresent} label="Camera detected">
              <select value={deviceId} onChange={(e) => setDeviceId(e.target.value)}
                className="mt-1 w-full bg-surface-0 border border-line-1 rounded px-1.5 py-1 text-fg-1 text-micro focus:border-accent focus:outline-none">
                <option value="">Default camera</option>
                {devices.map((d) => <option key={d.deviceId} value={d.deviceId}>{d.label}</option>)}
              </select>
            </PrereqRow>
            <PrereqRow ok={hasModel} warnOnly label="Venue model loaded (for pose)">
              {!hasModel && (
                <div className="flex items-center gap-2">
                  <span className="text-fg-2">Needed for the Pose step.</span>
                  <button onClick={addVenueModel} disabled={addingModel}
                    className="px-1.5 py-0.5 rounded border border-accent bg-accent-dim text-fg-1 text-micro disabled:opacity-40">
                    {addingModel ? 'Loading…' : 'Load model…'}
                  </button>
                </div>
              )}
            </PrereqRow>
            <div className="text-fg-3 flex items-center gap-1.5 pt-1"><AlertTriangle size={12} className="text-warn" /> Dim the room so the projection dominates.</div>
          </>
        )}

        {(step === 'camera' || step === 'intrinsics') && (
          <>
            <div className="text-fg-2 text-micro flex items-center gap-1.5"><Camera size={11} /> The live camera + board overlay are in the large left view — scroll to zoom, drag to pan.</div>
            {/* Capture backend: browser getUserMedia (UVC webcams) or OpenCV DirectShow (cameras
                getUserMedia can't drive — e.g. the PS3 Eye, addressed by index like vvvv). */}
            <div className="flex items-center gap-1 text-micro">
              <span className="text-fg-3">Capture via</span>
              {(['browser', 'native'] as cam.CaptureSource[]).map((s) => (
                <button key={s} onClick={() => { if (camOn) cam.stop(); setCamOn(false); setCamSource(s); }}
                  className={`px-1.5 py-0.5 rounded border ${camSource === s ? 'bg-accent/20 border-accent text-fg-1' : 'bg-surface-1 border-line-1 text-fg-3 hover:bg-surface-2'}`}>
                  {s === 'browser' ? 'Browser' : 'OpenCV (DShow)'}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <Camera size={13} className="text-fg-3 shrink-0" />
              {camSource === 'native' ? (
                <label className="flex-1 flex items-center gap-1.5 text-micro text-fg-3">
                  Device index
                  <input type="number" min={0} max={9} value={camIndex}
                    onChange={(e) => setCamIndex(Math.max(0, Math.min(9, parseInt(e.target.value || '0', 10))))}
                    className="w-14 bg-surface-0 border border-line-1 rounded px-1.5 py-1 text-fg-1 num focus:border-accent focus:outline-none" />
                  <span className="text-fg-2">try 0–5 until you see the Eye</span>
                </label>
              ) : (
                <select value={deviceId} onChange={(e) => setDeviceId(e.target.value)}
                  className="flex-1 bg-surface-0 border border-line-1 rounded px-1.5 py-1 text-fg-1 text-micro focus:border-accent focus:outline-none">
                  <option value="">Default camera</option>
                  {devices.map((d) => <option key={d.deviceId} value={d.deviceId}>{d.label}</option>)}
                </select>
              )}
              <button onClick={() => startCam()} className="px-2 py-1 rounded bg-surface-2 border border-line-1 text-fg-1 hover:bg-surface-3">{camOn ? 'Restart' : 'Start'}</button>
            </div>
            {/* Only the native source addresses a DirectShow device by index — and only then can the
                panel enumerate what that device really supports instead of offering presets. */}
            <CameraParamsPanel camOn={camOn} sessionKey={camSession} width={camMode.w} height={camMode.h} fps={camMode.fps}
              onReopen={reopenCam} deviceIndex={camSource === 'native' ? camIndex : undefined} />
            {camError && <div className="flex items-start gap-1.5 text-danger text-micro leading-snug"><AlertTriangle size={12} className="shrink-0 mt-0.5" /> {camError}</div>}
            {camBlank && !camError && (
              <div className="flex items-start gap-1.5 text-warn text-micro leading-snug">
                <AlertTriangle size={12} className="shrink-0 mt-0.5" />
                Camera opened but the image is black — another app (Teams · NDI Webcam · OBS) is likely holding it{camSource === 'native' ? ', or it needs a replug' : ''}. Close it{camSource === 'native' ? ' / unplug + replug the camera' : ''}, then press Restart{camSource === 'native' ? ' (or try another index)' : ''}.
              </div>
            )}
            <div className={`text-micro flex items-center gap-1 ${detect.found ? 'text-ok' : 'text-fg-3'}`}>
              {detect.found ? <><Check size={11} /> checkerboard detected</> : 'point the camera at the board + projection; board not detected yet'}
            </div>

            {step === 'camera' && (
              <>
                <div className="flex items-center gap-3 flex-wrap border-t border-line-1 pt-2">
                  <label className="flex items-center gap-1 text-fg-2">Cols<input type="number" min={3} value={cfg.cols} onChange={(e) => setCfg({ ...cfg, cols: Math.max(3, +e.target.value | 0) })} className={numCls} /></label>
                  <label className="flex items-center gap-1 text-fg-2">Rows<input type="number" min={3} value={cfg.rows} onChange={(e) => setCfg({ ...cfg, rows: Math.max(3, +e.target.value | 0) })} className={numCls} /></label>
                  <label className="flex items-center gap-1 text-fg-2">mm<input type="number" min={1} step={0.5} value={+(cfg.squareMeters * 1000).toFixed(1)} onChange={(e) => setCfg({ ...cfg, squareMeters: Math.max(0.001, +e.target.value / 1000) })} className={numCls} /></label>
                </div>
                <p className="text-fg-3 text-micro">Cols/Rows = <i>inner</i> corners (10×7-square board = 9×6). The projector shows white to light the board.</p>
              </>
            )}

            {step === 'intrinsics' && (
              <>
                <div className="border-t border-line-1 pt-2">
                  <div className="text-fg-2 mb-1">Coverage <span className="text-fg-3">— vary position + tilt + distance</span></div>
                  <CoverageGrid coverage={coverage} />
                </div>
                <div className="flex items-center gap-2">
                  <button onClick={capture} disabled={!camOn || !!busy}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-accent text-black hover:bg-accent-hover disabled:opacity-40 font-medium">
                    {busy?.startsWith('Capturing') ? <Loader2 size={13} className="animate-spin" /> : <Crosshair size={13} />} Capture ({poses})
                  </button>
                  <button onClick={solveIntrinsics} disabled={poses < 3 || !!busy}
                    className="px-3 py-1.5 rounded bg-surface-2 border border-line-1 text-fg-1 hover:bg-surface-3 disabled:opacity-40">Solve lens</button>
                </div>
                {cal?.intrinsicsRms != null && (
                  <div className="text-fg-2">Lens RMS: <QualityBadge value={cal.intrinsicsRms} band={intrinsicsBand(cal.intrinsicsRms)} /></div>
                )}
              </>
            )}
          </>
        )}

        {step === 'pose' && (
          <>
            <p className="text-fg-3 leading-relaxed">Anchor the projector in the venue. On the <b>projector</b>, put the crosshair on a distinct feature (click or arrow keys); then click the same point on the model in the <b>3D view (right)</b> — the model click pairs with wherever the crosshair is. Repeat ≥4 well-spread, non-coplanar points.</p>
            {!hasModel && (
              <div className="flex items-center gap-2">
                <span className="text-danger flex items-center gap-1"><AlertTriangle size={12} /> No venue model — the pose has nothing to anchor to.</span>
                <button onClick={addVenueModel} disabled={addingModel}
                  className="px-1.5 py-0.5 rounded border border-accent bg-accent-dim text-fg-1 text-micro disabled:opacity-40">
                  {addingModel ? 'Loading…' : 'Load model…'}
                </button>
              </div>
            )}
            <div className="border-t border-line-1 pt-2 space-y-1">
              <div className="text-fg-2">Points: <span className="num text-fg-1">{poseCount}</span> <span className="text-fg-3">/ ≥4</span></div>
              <div className="text-fg-2">Pose RMS: {cal?.poseRms != null ? <QualityBadge value={cal.poseRms} band={poseBand(cal.poseRms)} /> : <span className="text-fg-3">—</span>}</div>
              <SolveFailedNote surfaceId={surfaceId} count={poseCount} />
            </div>
            <button onClick={() => onClearPoses(surfaceId)} disabled={poseCount === 0}
              className="px-3 py-1.5 rounded bg-surface-2 border border-line-1 text-fg-1 hover:bg-surface-3 disabled:opacity-40">Clear points</button>
          </>
        )}

        {step === 'verify' && (
          <>
            <p className="text-fg-3 leading-relaxed">Confirm the result. Enable <b>test projection</b> to render the venue from the matched projector and check alignment on the real surface.</p>
            <div className="border-t border-line-1 pt-2 space-y-1">
              <div className="text-fg-2">Lens RMS: {cal?.intrinsicsRms != null ? <QualityBadge value={cal.intrinsicsRms} band={intrinsicsBand(cal.intrinsicsRms)} /> : '—'}</div>
              <div className="text-fg-2">Pose RMS: {cal?.poseRms != null ? <QualityBadge value={cal.poseRms} band={poseBand(cal.poseRms)} /> : '—'}</div>
              {cal?.intrinsics && <div className="num text-micro text-fg-3">fx {cal.intrinsics[0].toFixed(1)} · fy {cal.intrinsics[4].toFixed(1)} · cx {cal.intrinsics[2].toFixed(1)} · cy {cal.intrinsics[5].toFixed(1)}</div>}
            </div>
            <label className="flex items-center gap-1.5 cursor-pointer text-fg-2">
              <input type="checkbox" checked={testProj} onChange={(e) => setTestProj(e.target.checked)} className="bg-surface-0 border-line-2 rounded text-accent focus:ring-0" />
              <MonitorUp size={12} className="text-fg-3" /> Test projection (render venue from projector)
            </label>
            <div className={`flex items-center gap-1 text-micro ${testProj ? '' : 'opacity-40'}`}>
              <span className="text-fg-3">Look</span>
              {(['shaded', 'edges', 'wireframe'] as MeshLook[]).map((m) => (
                <button key={m} disabled={!testProj} onClick={() => setMeshLook(m)}
                  title={m === 'edges' ? 'Crease + outline edges only — what you align against the real object'
                    : m === 'wireframe' ? 'Every triangle — only useful on very coarse meshes'
                    : 'The venue materials as the show will render them'}
                  className={`px-1.5 py-0.5 rounded border ${meshLook === m ? 'bg-accent/20 border-accent text-fg-1' : 'bg-surface-1 border-line-1 text-fg-3 hover:bg-surface-2'} disabled:opacity-60`}>
                  {m === 'shaded' ? 'Shaded' : m === 'edges' ? 'Edges' : 'Wireframe'}
                </button>
              ))}
            </div>
          </>
        )}

        {busy && <div className="text-accent flex items-center gap-1.5"><Loader2 size={12} className="animate-spin" /> {busy}</div>}
        {log.length > 0 && (
          <div className="border-t border-line-1 pt-2 space-y-0.5 text-micro text-fg-3 font-mono">
            {log.map((l, i) => <div key={i} className={l.startsWith('✗') ? 'text-danger' : l.startsWith('✓') ? 'text-ok' : ''}>{l}</div>)}
          </div>
        )}
      </div>

      {/* Footer nav */}
      <div className="h-11 px-3 flex items-center justify-between border-t border-line-1 bg-surface-2 shrink-0">
        <button onClick={back} disabled={idx === 0} className="flex items-center gap-1 px-2 py-1 rounded text-mini text-fg-2 hover:text-fg-1 disabled:opacity-30"><ChevronLeft size={13} /> Back</button>
        {step === 'verify' ? (
          <button onClick={finish} className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-accent text-black hover:bg-accent-hover font-medium text-mini"><Check size={13} /> Apply &amp; finish</button>
        ) : (
          <button onClick={next} disabled={!canNext} title={!canNext ? gate[step].why : ''}
            className="flex items-center gap-1 px-3 py-1.5 rounded bg-accent text-black hover:bg-accent-hover disabled:opacity-40 font-medium text-mini">Next <ChevronRight size={13} /></button>
        )}
      </div>
    </WizardColumn>
    {/* `relative` is load-bearing: CameraViewport's root is `absolute inset-0`, so without a positioned
        parent it resolves against the nearest positioned ancestor — the workbench slot — and paints
        black over the 340px rail beside it. The wizard was then present, laid out and clickable, but
        invisible. Only shows up in the docked shell, whose slot container is the positioned ancestor. */}
    <WizardView title="Camera">
      <CameraViewport
        ref={viewportRef}
        active={camOn}
        detect={step === 'camera' || step === 'intrinsics' ? detect : { found: false }}
        placeholder="start the camera"
      />
    </WizardView>
    </WizardRoot>
  );
};

// --- subcomponents ---

const PrereqRow: React.FC<{ ok: boolean | null; warnOnly?: boolean; label: string; children?: React.ReactNode }> = ({ ok, warnOnly, label, children }) => (
  <div className="flex items-start gap-2">
    <span className="mt-0.5 shrink-0">
      {ok === null ? <Loader2 size={13} className="animate-spin text-fg-3" />
        : ok ? <Check size={13} className="text-ok" />
        : warnOnly ? <AlertTriangle size={13} className="text-warn" />
        : <X size={13} className="text-danger" />}
    </span>
    <div className="min-w-0 flex-1">
      <div className="text-fg-1">{label}</div>
      {children}
    </div>
  </div>
);

const QualityBadge: React.FC<{ value: number; band: 'ok' | 'warn' | 'danger' }> = ({ value, band }) => (
  <span className={`num font-medium ${bandColor[band]}`}>{value.toFixed(3)} px · {band === 'ok' ? 'good' : band === 'warn' ? 'fair' : 'poor'}</span>
);

// 3×3 frame-region grid (which cells a board centroid has hit) + near/far pips from area fraction.
const CoverageGrid: React.FC<{ coverage: { cx: number; cy: number; areaFrac: number }[] }> = ({ coverage }) => {
  const cells = useMemo(() => {
    const hit = new Array(9).fill(false);
    let near = false, far = false;
    for (const c of coverage) {
      const gx = Math.min(2, Math.max(0, Math.floor(c.cx * 3)));
      const gy = Math.min(2, Math.max(0, Math.floor(c.cy * 3)));
      hit[gy * 3 + gx] = true;
      if (c.areaFrac > 0.18) near = true;
      if (c.areaFrac < 0.08) far = true;
    }
    return { hit, near, far };
  }, [coverage]);
  return (
    <div className="flex items-center gap-2">
      <div className="grid grid-cols-3 gap-0.5 w-16">
        {cells.hit.map((h, i) => <div key={i} className={`aspect-square rounded-[1px] ${h ? 'bg-accent' : 'bg-surface-3'}`} />)}
      </div>
      <div className="text-micro space-y-0.5">
        <div className={cells.near ? 'text-ok' : 'text-fg-3'}>{cells.near ? '✓' : '○'} near (large)</div>
        <div className={cells.far ? 'text-ok' : 'text-fg-3'}>{cells.far ? '✓' : '○'} far (small)</div>
      </div>
    </div>
  );
};
