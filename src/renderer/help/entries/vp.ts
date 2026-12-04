import type { HelpEntry } from '../types';

// Virtual production (plugins/virtual-production): the VP context, its camera inspector, the Health tab and the
// status-bar chip (UX1, plans/vp-ux.md §8: one F1 entry per VP control). Ids are stable "vp.<fn>" — never rename.
export const vpHelp: HelpEntry[] = [
  {
    id: 'vp.status-chip',
    title: 'VP status chip',
    short: 'Is virtual production working? Tracking, timecode and delay age, from every workbench. Click for VP Health.',
    body: 'The chip in the status bar reads the LIVE tracker, not the settings: "tracking 50 Hz" means poses are arriving right now. It turns red with the camera\'s name the moment a tracker stops (and a notice pops up once), amber when timecode has no signal or a camera\'s delay was never measured or was measured more than a day ago, and says "engine off" when the native engine is not running. Hover it for one line per camera; click it to open the VP Health tab.',
    group: 'Virtual production',
    keywords: ['vp', 'tracking', 'freed', 'status', 'lost', 'timecode', 'ltc', 'delay', 'health'],
  },
  {
    id: 'vp.health',
    title: 'VP Health',
    short: 'Rolling 10 s graphs per camera: packet rate, jitter, packet age and timecode lock, with a verdict in words.',
    body: 'A dock tab in the Virtual Production workbench (View ▸ VP Health, or click the VP chip). Each tracked camera gets a verdict — "Tracking steady: 50 Hz, jitter 0.04 mm" — and four lanes over the last 10 seconds: Rate (packets per second), Jitter (the tracker\'s own noise, position σ over one second; the angle σ is in the verdict), Age (how old the newest packet is) and the timecode strip (green locked, amber no signal). Below the verdict: the delay in use against the last measured one.',
    group: 'Virtual production',
    keywords: ['vp', 'graph', 'jitter', 'rate', 'age', 'noise', 'tracker', 'monitor'],
  },
  {
    id: 'vp.source',
    title: 'Camera source',
    short: 'FreeD tracker (a tracked cinema camera) or a fixed stage eye with no tracker.',
    body: 'A FreeD tracker listens on a UDP port for the tracking system\'s FreeD output (VIVE Mars, Stype, Mo-Sys…). A fixed stage eye has no tracker: it is placed by its stage offset, and is the viewpoint an outer frustum is projected from.',
    group: 'Virtual production',
    keywords: ['vp', 'freed', 'fixed', 'stage eye', 'tracker', 'port'],
  },
  {
    id: 'vp.freed-id',
    title: 'FreeD camera',
    short: 'Which camera id this camera takes from the port: Any, or the tracker\'s Rover id (1, 2, 3).',
    body: 'One FreeD stream can carry several cameras, each stamped with an id. Any takes every packet on the port (one camera per port); pick the id when two Rovers send to the same port.',
    group: 'Virtual production',
    keywords: ['vp', 'freed', 'camera id', 'rover', 'mars'],
  },
  {
    id: 'vp.axes',
    title: 'Axes',
    short: 'How the tracker\'s axes map onto the 3D scene (VIVE Mars, FreeD Z-up, Unreal, or custom).',
    group: 'Virtual production',
    keywords: ['vp', 'axes', 'up', 'coordinate', 'mars', 'unreal'],
  },
  {
    id: 'vp.filter',
    title: 'Tracking filter',
    short: 'None, or a one-euro filter that smooths a still camera without lagging a fast move.',
    body: 'One-euro: Min cutoff (Hz) sets how much a still camera is smoothed (lower = steadier); Beta sets how quickly the filter lets go when the camera moves fast. Check the result on VP Health\'s jitter lane — the jitter shown there is the tracker\'s RAW noise, before the filter.',
    group: 'Virtual production',
    keywords: ['vp', 'filter', 'one euro', 'smooth', 'jitter'],
  },
  {
    id: 'vp.place-at-camera',
    title: 'Place at the current camera position',
    short: 'Put this fixed stage eye exactly where a tracked camera stands now.',
    body: 'Copies the chosen tracked camera\'s live position and orientation into this fixed eye\'s stage offset (its tracker → lens offset is reset). Refused, with a notice, while that camera is not receiving tracking — a stale pose is the one not to copy.',
    group: 'Virtual production',
    keywords: ['vp', 'fixed', 'stage eye', 'outer frustum', 'place', 'copy pose'],
  },
  {
    id: 'vp.measure-delay',
    title: 'Measure delay',
    short: 'Measure the tracking delay from the camera\'s own picture, then Apply it.',
    body: 'In the camera\'s Timing section: pick the surface that shows this camera\'s feed, press Measure delay and pan the camera sharply a few times. The result is shown with its confidence and applied only when you press Apply — which also records when it was measured, so the VP chip can say how old it is.',
    group: 'Virtual production',
    keywords: ['vp', 'delay', 'latency', 'measure', 'timing', 'sync'],
  },
  {
    id: 'vp.start-in-vp',
    title: 'Start in Virtual Production',
    short: 'Open ArtLux on the Virtual Production workbench.',
    body: 'Preferences ▸ Appearance: when on, ArtLux opens on the Virtual Production workbench instead of the one you left.',
    group: 'Virtual production',
    keywords: ['vp', 'startup', 'boot', 'workspace', 'open'],
  },
  {
    id: 'vp.new-project',
    title: 'New VP project',
    short: 'A new project with one tracked camera, opened on the Virtual Production workbench.',
    group: 'Virtual production',
    keywords: ['vp', 'new', 'project', 'welcome', 'camera'],
  },
];
