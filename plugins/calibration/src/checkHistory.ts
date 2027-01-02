// WHAT IS KNOWN ABOUT A PROJECTOR HAVING MOVED: the last check in the log that is about the calibration it has NOW.
//
// The log is one file for the whole PC (calibAudit.ts), and a surface id says nothing about the project: two projects made from one template
// share theirs. So each line carries `calibMark`, made from the numbers of the solve. It is the same after the file is moved or copied, and
// another one after every new calibration. A line without it, or with another one, is NEVER taken as proof.
// Pure, and imports types only: scripts/test-assistant.cjs runs it.

import type { CalibReference, ProjectorCalibration } from '../../../shared/protocol';

/** A short mark of this solve (FNV-1a over lens and pose). Not for security: only to tell two calibrations apart. */
export function calibMark(c: Pick<ProjectorCalibration, 'intrinsics' | 'rotation' | 'translation'>): string {
  let h = 0x811c9dc5;
  for (const ch of JSON.stringify([c.intrinsics, c.rotation, c.translation])) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193);
  return (h >>> 0).toString(16).padStart(8, '0');
}

/** The stored dots are from an earlier calibration: a check against them reports the recalibration itself as movement. */
export function referenceIsOld(r: CalibReference, c: ProjectorCalibration): boolean {
  if (r.calibration) return r.calibration !== calibMark(c);
  return !!c.calibratedAt && Date.parse(r.capturedAt) < Date.parse(c.calibratedAt) - 1000; // written right AFTER its own calibration
}

export interface CheckLine { ts: string; outcome: string; detail: string; driftMm: number | null; matched: number | null; expected: number | null; oldReference: boolean }
export interface CheckHistory {
  /** The newest line of this calibration that measured something. */
  measured: CheckLine | null;
  /** A newer try that measured nothing. */
  failed: CheckLine | null;
  /** There are lines for this screen that cannot be told to be about this calibration. */
  others: boolean;
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** `log` is oldest first, as calibAudit gives it. */
export function checkHistory(log: Record<string, unknown>[], surfaceId: string, c: ProjectorCalibration): CheckHistory {
  const mark = calibMark(c), out: CheckHistory = { measured: null, failed: null, others: false };
  for (let i = log.length - 1; i >= 0 && !out.measured; i--) {
    const l = log[i]; if (!l || l.event !== 'surface' || l.surfaceId !== surfaceId) continue;
    if (l.calibration !== mark) { out.others = true; continue; }
    const line: CheckLine = { ts: String(l.ts), outcome: String(l.outcome), detail: String(l.detail ?? ''), driftMm: num(l.driftMm), matched: num(l.matched), expected: num(l.expected), oldReference: l.oldReference === true };
    if (line.outcome === 'aborted') out.failed ??= line; else out.measured = line;
  }
  return out;
}
