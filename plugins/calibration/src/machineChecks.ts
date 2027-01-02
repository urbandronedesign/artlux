// What THIS computer has for a calibration: asked by the panel (MachineCheck.tsx) and by the assistant's tool, so both say the same.

import * as calibNative from './calibNative';

export interface Check { label: string; /** null: missing, and only some ways of calibrating need it. */ ok: boolean | null; detail: string }

export async function machineChecks(): Promise<Check[]> {
  const [displays, engine, cams, blender, show] = await Promise.all([
    window.artlux?.listDisplays?.().catch(() => []) ?? Promise.resolve([]),
    calibNative.calibAvailable().catch(() => false),
    navigator.mediaDevices?.enumerateDevices?.().then((d) => d.filter((x) => x.kind === 'videoinput').length).catch(() => 0) ?? Promise.resolve(0),
    window.artlux?.findBlender?.().catch(() => null) ?? Promise.resolve(null),
    window.artlux?.suiteOtherApp?.().catch(() => null) ?? Promise.resolve(null),
  ]);
  const n = (displays as unknown[]).length;
  return [
    { label: 'Displays', ok: n > 1, detail: n > 1 ? `${n} — ${n - 1} can host a projector` : `${n} — connect the projectors as displays` },
    { label: 'Calibration engine', ok: engine, detail: engine ? 'OpenCV ready' : 'missing — the camera methods are unavailable; Manual still works' },
    { label: 'Camera', ok: cams > 0 ? true : null, detail: cams > 0 ? `${cams} found` : 'none — Manual needs none; Auto-Align and Board do' },
    { label: 'Blender', ok: blender ? true : null, detail: blender ? 'found' : 'not found — needed only to import a .blend venue' },
    { label: 'ArtLux Show', ok: show ? !!show.exe : null, detail: show?.exe ? 'installed — the hand-off can open it' : 'not installed — needed to hand the rig to the show' },
  ];
}
