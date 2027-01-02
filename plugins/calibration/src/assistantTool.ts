// WHAT AN ASSISTANT MAY ASK ABOUT THE CALIBRATION (docs/ASSISTANT.md): the state of each projector, and what is wrong with the rig.
//
// WHETHER A PROJECTOR HAS MOVED is never claimed from nothing: only the last check of this very calibration is told, with its date.
//
// IT ONLY READS. It starts no calibration: somebody must stand in the room, and a wrong solve costs a venue its alignment.
// `calibrationAnswer` is PURE: everything comes in, so scripts/test-assistant.cjs runs it on rigs with faults put in on purpose.

import type { CalibRig, DisplayInfo, ProjectorOutput } from '../../../shared/protocol';
import { WINDOWED_DISPLAY } from '../../../shared/protocol';
import { softEdgeWords } from '../../../shared/projectionLight';
import { isStale } from './blendStale';
import { getHost } from './calibHost';
import { calibAuditTail } from './calibNative';
import { getState } from './calibSession';
import { checkHistory, referenceIsOld } from './checkHistory';
import { machineChecks, type Check } from './machineChecks';
import { signOffStale } from './signOff';
import { outputName, type SurfaceLite } from './useHostData';

export interface CalibrationFacts {
  outputs: ProjectorOutput[]; surfaces: SurfaceLite[]; displays: Pick<DisplayInfo, 'id' | 'label'>[]; rig: CalibRig | undefined; markers: number;
  /** The projector whose wizard is open. */
  open: string | null; machine: Check[];
  /** The log of the checks on this PC, oldest first. */
  log: Record<string, unknown>[]; now: Date;
}
/** More than this, in pixels of the projector, is seen on the wall as a double line. */
const LARGE = 3;
const METHOD = { board: 'with the board and a camera', manual: 'by hand', refined: 'by hand, and the lens refined from the points' } as const;
const day = (iso: string | undefined): string => (iso ? iso.slice(0, 10) : 'a day that is not recorded');

const two = (n: number): string => String(n).padStart(2, '0');
const local = (d: Date): string => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
function moment(iso: string, now: Date): string {
  const d = new Date(iso); if (Number.isNaN(d.getTime())) return 'a day that is not recorded';
  const ago = Math.round((Date.parse(local(now)) - Date.parse(local(d))) / 86_400_000);
  return `${local(d)} at ${two(d.getHours())}:${two(d.getMinutes())} (${ago <= 0 ? 'today' : ago === 1 ? 'yesterday' : `${ago} days ago`})`;
}

/** One sentence on the last check, and whether it found a movement. */
function lastCheck(f: CalibrationFacts, o: ProjectorOutput): { text: string; moved: boolean } {
  const h = checkHistory(f.log, o.surfaceId, o.calibration!), m = h.measured, seen = m?.expected ? `${m.matched ?? 0} of ${m.expected} dots seen` : '';
  const few = !!m?.expected && (m.matched ?? 0) / m.expected < 0.6, moved = !!m && !m.oldReference && m.outcome !== 'ok' && !few && m.driftMm != null;
  const found = !m ? `never checked since this calibration${h.others ? ' (the log of this PC has checks for this screen, but of another calibration or project)' : ''}`
    : `last check on ${moment(m.ts, f.now)}: ${m.oldReference ? `${m.driftMm?.toFixed(1) ?? 'an unknown number of'} mm, but measured against the scan of an OLDER calibration, so it proves nothing`
      : few || m.driftMm == null ? `NOT CLEAR, ${seen || 'no dots seen'}: it has moved far, or something stands in the light or in front of the camera`
      : moved ? `MOVED by about ${m.driftMm.toFixed(1)} mm on the surface` : `in place, within ${m.driftMm.toFixed(1)} mm`}`;
  return { text: `${found}${h.failed ? `; the last try, on ${moment(h.failed.ts, f.now)}, measured nothing: ${h.failed.detail}` : ''}`, moved };
}

/** What the PROJECT lacks for a check with the camera. */
function lacks(f: CalibrationFacts, o: ProjectorOutput): string[] {
  const ref = f.rig?.references?.find((r) => r.surfaceId === o.surfaceId), out: string[] = [];
  if (!o.enabled) out.push('the output is switched off');
  if (!f.rig?.camera) out.push('a saved camera'); else if (f.rig.camera.cameraK.length !== 9) out.push('the lens of the camera');
  if (!f.markers) out.push('registered markers');
  if (!ref) out.push('a stored scan, which only Auto-Align makes (a calibration by hand has none)'); else if (referenceIsOld(ref, o.calibration!)) out.push('a scan of the present calibration: the stored one is older, and would report a false movement');
  return out;
}

export function calibrationAnswer(f: CalibrationFacts): string {
  const name = (o: ProjectorOutput): string => `"${outputName(o, f.surfaces).replace(/\s+/g, ' ').slice(0, 80)}"`, shown = f.outputs.filter((o) => o.enabled);
  const done = (o: ProjectorOutput): boolean => o.calibration?.poseRms != null, rig = shown.filter(done), todo = shown.filter((o) => !done(o)), faults: string[] = [], maybe: string[] = [];
  const screen = (o: ProjectorOutput) => f.displays.find((d) => d.id === o.displayId);
  const line = (o: ProjectorOutput): string => {
    const c = o.calibration, where = o.displayId == null ? 'no display chosen' : o.displayId === WINDOWED_DISPLAY ? 'in a window, not on a projector' : screen(o) ? `on the display "${screen(o)!.label}"` : 'its display is not connected';
    const state = f.open === o.surfaceId ? 'its calibration is open now' : done(o) ? `calibrated on ${day(c!.calibratedAt)}${c!.intrinsicsSource ? ` ${METHOD[c!.intrinsicsSource]}` : ''}, error ${c!.poseRms!.toFixed(1)} pixels${c!.posePicks?.length ? ` over ${c!.posePicks.length} points` : ''}, ${o.useCalibration ? 'in use' : 'NOT in use'}`
      : c?.poseSeeded ? 'NOT calibrated: it only has a starting position, and its points are not solved' : 'NOT calibrated';
    return `- projector ${name(o)}: switched ${o.enabled ? 'on' : 'OFF'}, ${where}; ${state}; ${o.blend ? `blend solved on ${day(o.blend.solvedAt)}` : 'no solved blend'}, ${softEdgeWords(o.softEdge) ? `soft edge set by hand: ${softEdgeWords(o.softEdge)} of its picture` : 'no soft edge'}`;
  };
  for (const o of shown) {
    if (o.displayId == null) faults.push(`${name(o)} is on, but has no display chosen, so it shows nothing.`);
    else if (o.displayId !== WINDOWED_DISPLAY && f.displays.length && !screen(o)) faults.push(`The display of ${name(o)} is not connected.`);
    if (done(o) && o.calibration!.poseRms! > LARGE) faults.push(`The calibration of ${name(o)} has a large error: ${o.calibration!.poseRms!.toFixed(1)} pixels. One wrong point is enough for that: look at the points, or calibrate it again.`);
    if (done(o) && !o.useCalibration) maybe.push(`${name(o)} is calibrated, but the calibration is not in use.`);
  }
  // Also of those that are OFF: the app switches an output off when its display is gone, so away from the venue all of them are.
  const known = f.outputs.filter(done), checks = new Map(known.map((o) => [o.surfaceId, lastCheck(f, o)])), gone = known.filter((o) => checks.get(o.surfaceId)!.moved);
  if (gone.length) faults.push(`${gone.map(name).join(' and ')} had moved at the last check. Find out why, then calibrate again.`);
  const twice = new Map<number, ProjectorOutput[]>();
  for (const o of shown) if (o.displayId != null && o.displayId !== WINDOWED_DISPLAY) twice.set(o.displayId, [...(twice.get(o.displayId) ?? []), o]);
  for (const l of twice.values()) if (l.length > 1) faults.push(`${l.map(name).join(' and ')} are on the same display, so only one of them is seen.`);
  const old = rig.filter((o) => isStale(o, rig));
  if (old.length) faults.push(`The blend of ${old.map(name).join(', ')} is old: a projector was calibrated, added or removed after it was solved. Solve the blend again.`);
  if (rig.length > 1 && !rig.some((o) => o.blend || softEdgeWords(o.softEdge))) maybe.push('No blend is solved. Where two pictures overlap the wall is brighter.');
  if (f.rig?.testBackup) maybe.push('A test picture is on the projectors. The picture of the show is kept and comes back with "Back to the show".');
  const signed = f.rig?.signOff;
  if (signed && signOffStale(signed, f.outputs)) faults.push(`The rig was signed off on ${day(signed.at)}, and was changed after that. It must be checked and signed again.`);
  for (const m of f.machine) if (m.ok === false) maybe.push(`This PC: ${m.label}, ${m.detail}.`);

  const next = gone.length ? `look why ${name(gone[0]!)} has moved, then calibrate it again` : todo.length ? `calibrate ${name(todo[0]!)}` : rig.length > 1 && (old.length || !rig.every((o) => o.blend)) ? 'solve the blend' : rig.length && (!signed || signOffStale(signed, f.outputs)) ? 'check the wall and sign off' : rig.length ? 'nothing' : 'switch on the projectors in Projection Outputs';
  const some = (t: string, x: string[]): string => (x.length ? `${t}: ${x.length}\n${x.slice(0, 30).map((y) => `- ${y}`).join('\n')}` : '');
  // The same gap for all is said once: fourteen projectors without a camera are one sentence, not fourteen.
  const movement = (): string => {
    if (!known.length) return '';
    const say = known.slice(0, 60).map((o) => `- ${name(o)}: ${checks.get(o.surfaceId)!.text}`), by = new Map<string, string[]>();
    for (const o of known) { const k = lacks(f, o).join('; '); by.set(k, [...(by.get(k) ?? []), name(o)]); }
    const can = [...by].map(([k, l]) => `${by.size === 1 ? 'every calibrated projector' : l.slice(0, 20).join(', ')}: ${k ? `NOT possible, missing: ${k}` : 'the project has what it needs; the camera must also see at least 4 marker points'}`);
    return `Has a projector moved? Today is ${local(f.now)}. Only these checks tell, each only for its own moment; what happened after it is NOT known:\n${say.join('\n')}\nA check with the camera now, ${can.join('. ')}.`;
  };
  return [
    `${f.outputs.length} projector outputs: ${shown.length} switched on, ${rig.length} of these calibrated, ${todo.length} not.${f.outputs.length > shown.length ? ` ${f.outputs.length - shown.length} switched OFF, so they are not part of the rig.` : ''}`,
    some('Faults', faults) || (rig.length ? 'No fault found in the calibration.' : 'Nothing is calibrated yet.'), some('Perhaps meant so', maybe),
    f.outputs.slice(0, 60).map(line).join('\n'),
    `Sign-off: ${signed ? `signed on ${day(signed.at)}` : 'none yet'}.`,
    movement(),
    `This PC: ${f.machine.map((m) => `${m.label}: ${m.detail}`).join('; ')}.`,
    `The next thing to do: ${next}.`,
    'A calibration and a check are started by a person in the room, never from here.',
  ].filter(Boolean).join('\n');
}

/** The rig as it is now. */
export async function readCalibration(): Promise<string> {
  const h = getHost(); if (!h) throw new Error('The editor is not ready yet. Ask again in a moment.');
  const scene = h.scene3D.get() as { calibRig?: CalibRig; markerMap?: { markers?: unknown[] } } | undefined;
  const [machine, displays, log] = await Promise.all([machineChecks(), window.artlux?.listDisplays?.().catch(() => []) ?? [], calibAuditTail(2000).catch(() => [])]);
  return calibrationAnswer({ outputs: (h.projectorOutputs.list() ?? []) as ProjectorOutput[], surfaces: (h.surfaces.list() ?? []) as SurfaceLite[], displays, rig: scene?.calibRig, markers: scene?.markerMap?.markers?.length ?? 0, open: getState().target, machine, log, now: new Date() });
}
