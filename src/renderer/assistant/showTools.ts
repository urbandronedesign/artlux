// WHAT AN ASSISTANT MAY ASK ABOUT THE OPEN PROJECT: look, find, check, now (docs/ASSISTANT.md). Core, like coreAutomationProvider:
// the document is core's, so its tools are too, and plugins/assistant only carries them out of the app.
//
// PURE: everything it reads is handed in (ShowToolDeps), so scripts/test-assistant.cjs runs it on saved projects without the app.
//
// WRITTEN FOR A SMALL MODEL, on what the trial with the farm showed (plans/app-mcp.md, result of 0b):
//   · whole sentences that say when a list is complete ("there are no others") — the model answers from them, it does not derive;
//   · COUNTS above every list, because a cut list was counted by guessing its pattern;
//   · the rules of the app (footprint, collisions, light or strip) come from addressing.ts and fixtureKind.ts, never from here.
import type { AssistantTool } from '@artlux/sdk/renderer';
import type { AssetEntry, DocChunk, FixtureProfileSummary, ProjectData, ProjectorModelSpec, ProjectorOutput, ProjectorRig, SceneModel, TrackingZone } from '../../../shared/protocol';
import { isFilePath, mapAssetPaths } from '../../../shared/assetPaths';
import { movedSince, softEdgeWords, bestRoom, findSetups, reportRig, type RigReport, type Room, SHIPPED_PROJECTORS } from '@artlux/projection';
import type { AudioMix, Controller, Cue, CueBank, Fixture, FixtureGroup, Scene, SmTransition, SmTrigger, StateMachine, Surface, SurfaceContent, Timeline, VideoClip } from '../types';
import { crossKindPatches, destKey, findCollisions, fixtureFootprint, fixtureSpans, resolveDest, universeCapacity, type DestDefaults, type ProfileMap } from '../services/addressing';
import { isLight } from '../services/fixtureKind';
import { searchDocs } from '../services/docSearch';
import { EFFECT_NAMES } from '../gpu/effects';
import { PALETTE_NAMES } from '../gpu/palettes';
import type { HelpEntry } from '../help/types';
import { deskMark, EDITS, makeProposal, type Desk, type Proposal, type ProposalInput } from './proposals';

export interface ShowToolDeps {
  /** ArtLux Calibrator: it opens the same file, and shows of it the projectors, their surfaces and the venue. Lights, scenes and states are
   *  Show's: here they would be read as faults, because the plugins that know them are not in this app. */
  calibrator?: boolean;
  /** The document as it would be saved now. */
  project(): ProjectData;
  profiles(): ProfileMap;
  defaults(): DestDefaults;
  /** A plugin's trigger as a sentence, and what it names that is not there. Undefined: no plugin here knows it. */
  explain(t: SmTrigger): { text: string; missing: string[] } | undefined;
  exists(paths: string[]): Promise<boolean[]>;
  library(): Promise<FixtureProfileSummary[]>;
  manual(): Promise<DocChunk[]>;
  help(): HelpEntry[];
  now(): NowFacts;
  /** Only where projectors are placed (not in ArtLux Show): what `propose` works on. It can show a proposal, and change nothing. */
  desk?: {
    input(): ProposalInput; waiting(): boolean; show(p: Proposal): void; takeLast(): string | null; setRead(mark: string): void; wasRead(): string | null;
  };
}
export interface NowFacts {
  playing: boolean; held: boolean; booting: boolean; playhead: number; duration: number; showTime: number;
  stateId: string | null; stateSec: number; sceneId: string | null; fps: number; frameP99: number; longFrames: number;
}

/** The project as the tools read it: ProjectData leaves the renderer's own types open. */
interface Doc {
  name: string;
  surfaces: Surface[]; fixtures: Fixture[]; controllers: Controller[]; groups: FixtureGroup[]; scenes: Scene[]; banks: CueBank[];
  timeline: Timeline | undefined; sm: StateMachine | undefined; outputs: ProjectorOutput[]; zones: TrackingZone[]; models: SceneModel[]; rig: ProjectorRig;
  assets: AssetEntry[]; audio: AudioMix | undefined; schedule: Array<{ name?: string; enabled?: boolean; time?: string; days?: number[]; action?: unknown }>; brightness: number;
}
const list = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v.filter(Boolean) as T[]) : []);
function docOf(p: ProjectData, calibrator = false): Doc {
  const all = p as unknown as Record<string, any>, d: Record<string, any> = calibrator ? { surfaces: all.surfaces, projectorOutputs: all.projectorOutputs, projectorRig: all.projectorRig, scene3D: { models: all.scene3D?.models }, assets: all.assets, timeline: all.timeline } : all;
  return {
    name: '', surfaces: list(d.surfaces), fixtures: list(d.fixtures), controllers: list(d.controllers), groups: list(d.groups), scenes: list(d.scenes), banks: list(d.cueBanks),
    timeline: d.timeline, sm: d.stateMachine?.states?.length ? d.stateMachine : undefined, outputs: list(d.projectorOutputs), zones: list(d.scene3D?.trackingZones), models: list(d.scene3D?.models), rig: { projectors: list(d.projectorRig?.projectors), models: list(d.projectorRig?.models) } as ProjectorRig,
    assets: list(d.assets), audio: d.audio, schedule: list(d.schedule), brightness: d.globalBrightness ?? 1,
  };
}

const q = (s: string | undefined): string => `"${(s ?? '').replace(/\s+/g, ' ').slice(0, 80) || 'without a name'}"`;
const pct = (n: number | undefined, or = 1): string => `${Math.round((n ?? or) * 100)}%`;
const sec = (n: number | undefined): string => `${Math.round((n ?? 0) * 100) / 100} s`;
const file = (p: string | undefined): string => (p ?? '').split(/[\\/]/).pop() ?? '';
const byId = <T extends { id: string }>(l: readonly T[] | undefined, id: string | null | undefined): T | undefined => l?.find((x) => x.id === id);
const many = (n: number, one: string, more = `${one}s`): string => `${n} ${n === 1 ? one : more}`;
/** "Ceiling 60, North wall 60" — the counts a model must not make itself. */
const tally = (names: string[]): string => { const m = new Map<string, number>(); for (const n of names) m.set(n, (m.get(n) ?? 0) + 1); return [...m].sort((a, b) => b[1] - a[1]).slice(0, 20).map(([n, c]) => `${n} ${c}`).join(', '); };
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// ── one thing, in a sentence ─────────────────────────────────────────────────────────────────────────

function channels(f: Fixture, profiles: ProfileMap): string {
  const n = fixtureFootprint(f, profiles);
  if (!n) return 'channels unknown, because its profile is missing';
  const end = f.startAddress + n - 1, over = Math.floor((end - 1) / 512);
  return `universe ${f.universe}, channels ${f.startAddress}-${over ? `512, and on to channel ${((end - 1) % 512) + 1} of universe ${f.universe + over}` : end} (${many(n, 'channel')})`;
}
function fixtureLine(d: Doc, f: Fixture, profiles: ProfileMap, full = false): string {
  const levels = Object.entries((f.dmx ?? {}) as Record<string, number>);
  const what = isLight(f) ? `light, model ${f.profileId}${f.profileMode ? `, mode ${f.profileMode}` : ''}` : `LED strip, ${many(f.ledCount, 'LED')}, takes its colours from surface ${q(byId(d.surfaces, f.surfaceId)?.name ?? 'none')}`;
  const groups = d.groups.filter((g) => g.fixtureIds?.includes(f.id)).map((g) => q(g.name));
  return `- ${q(f.name)}: ${what}; ${channels(f, profiles)}; controller ${f.controllerId ? q(byId(d.controllers, f.controllerId)?.name ?? 'one that does not exist') : 'none, so it goes to the default output of the app settings'}`
    + (groups.length ? `; group ${groups.join(', ')}` : '') + (full && levels.length ? `\n  levels now: ${levels.map(([k, v]) => `${k} ${pct(v)}`).join(', ')}` : '');
}
function contentOf(c: SurfaceContent | undefined, tl: Timeline | undefined): string {
  if (!c || c.type === 'NONE') return 'nothing';
  const layer = (id: string | undefined): string => q(byId(tl?.layers, id)?.name ?? 'of a scene');
  switch (c.type) {
    case 'EFFECT': return `the effect ${q(EFFECT_NAMES[c.effectId ?? 0] ?? String(c.effectId))} in the colours ${q(PALETTE_NAMES[c.paletteId ?? 0] ?? String(c.paletteId))}, speed ${pct(c.speed)}, intensity ${pct(c.intensity)}`;
    case 'LAYER': return `the timeline layers ${(c.layerIds?.length ? c.layerIds : [c.layerId]).map((i) => layer(i)).join(', ')}`;
    case 'PROGRAM': return 'the whole timeline';
    case 'TRACKING': return `dots for the people that the LiDAR sees${c.bgLayerId ? `, over the timeline layer ${layer(c.bgLayerId)}` : ''}`;
    case 'TEXT': return `the text ${q((c as { textBody?: string }).textBody)}`;
    default: { const named = [c.ndiName, c.spoutName, [c.syphonAppName, c.syphonName].filter(Boolean).join(' ')].find(Boolean); return `${String(c.type).toLowerCase().replace(/_/g, ' ')}${isFilePath(c.url) ? ` ${file(c.url)}` : named ? ` ${q(named)}` : ''}`; }
  }
}
function clipOf(d: Doc, tl: Timeline, c: VideoClip): string {
  const take = byId(tl.lightingTakes as Array<{ id: string; name: string; parts?: Array<{ channels?: object }> }> | undefined, c.lighting?.takeId);
  const moves = [...new Set((take?.parts ?? []).flatMap((p) => Object.keys(p.channels ?? {})))];
  const what = c.lighting ? `${take ? `the recorded light movement ${q(take.name)}, which moves only ${moves.join(' and ')}` : 'a light movement'}, on the group ${q(byId(d.groups, c.lighting.groupId)?.name)} and no other lights`
    : c.content && c.content.type !== 'VIDEO' ? contentOf(c.content, tl) : c.path ? `file ${file(c.path)}` : 'a picture';
  return `  clip ${q(c.name)} on layer ${q(byId(tl.layers, c.layerId)?.name)}, from ${sec(c.start)} to ${sec(c.start + c.duration)}: ${what}`;
}
function timelineOf(d: Doc, tl: Timeline | undefined): string {
  if (!tl) return 'no timeline';
  const clips = tl.clips ?? [], lanes = (tl as { automation?: unknown[] }).automation?.length ?? 0, sounds = tl.audio?.clips?.length ?? 0;
  return `a timeline of ${sec(tl.duration)} that ${tl.loop ? 'loops' : tl.holdAtEnd ? 'plays once and holds its last frame' : 'plays once'}, with ${many(clips.length, 'clip')}${sounds ? `, ${many(sounds, 'sound')}` : ''}${lanes ? `, ${many(lanes, 'automation lane')}` : ''}${clips.slice(0, 40).map((c) => `\n${clipOf(d, tl, c)}`).join('')}${clips.length > 40 ? `\n  and ${clips.length - 40} more clips` : ''}`;
}
function when(deps: ShowToolDeps, d: Doc, t: SmTransition): string {
  const g = t.trigger, from = byId(d.scenes, byId(d.sm?.states, t.from)?.sceneId)?.timeline ?? d.timeline;
  switch (g.kind) {
    case 'manual': return 'only by hand: the operator presses it';
    case 'afterDelay': return `by itself, ${sec(g.seconds)} after the state began`;
    case 'atTime': return `when the timeline passes ${sec(g.time)}`;
    case 'onMarker': return `when the timeline passes the marker ${q(byId(from?.markers as Array<{ id: string; name?: string }> | undefined, g.markerId)?.name)}`;
    case 'onClipEnd': return `when a clip on the layer ${q(byId(from?.layers, g.layerId)?.name)} ends`;
    case 'onTimelineEnd': return 'when its timeline ends';
    case 'osc': return `when the OSC message ${g.oscAddress} comes${g.oscSender ? ` from ${q(g.oscSender)}` : ''}`;
    case 'plugin': return `when ${deps.explain(g)?.text ?? `a trigger that is not in this app (${g.source}) fires: it never does`}`;
  }
  return 'never: this app does not know its trigger';
}
const wayOf = (deps: ShowToolDeps, d: Doc, t: SmTransition): string =>
  `${t.fromAny ? 'from ANY state' : q(byId(d.sm?.states, t.from)?.name)} -> ${q(byId(d.sm?.states, t.to)?.name)}: ${when(deps, d, t)}; fade ${sec(t.fadeSec)}${t.requireEnd ? '; only after the timeline of the state has finished' : ''}`;
const sceneOf = (d: Doc, s: Scene): string =>
  `- scene ${q(s.name)}: brightness ${pct(s.globalBrightness)}${(s.surfaces ?? []).map((x) => `\n  surface ${q(x.name)} shows ${contentOf(x.content, s.timeline)}`).join('')}\n  ${timelineOf(d, s.timeline)}`;
const cueOf = (b: CueBank, c: Cue): string => `- cue ${q(c.name)} in ${q(b.name)}, row ${c.row}, column ${c.col + 1}: changes ${many(c.entries?.length ?? 0, 'value')}${c.lighting?.length ? ` and ${many(c.lighting.length, 'light pose')}` : ''}, fade ${sec(c.fadeSec)}`;

// ── projectors placed in the 3D scene ────────────────────────────────────────────────────────────────

const m2 = (n: number): string => `${Math.round(n * 100) / 100} m`;
const at = (v: { x: number; y: number; z: number }): string => `x ${m2(v.x)}, height ${m2(v.y)}, z ${m2(v.z)}`;
/** What every beam does: about a second of arithmetic in a room of fourteen machines, and a model asks again and again. */
const seen = { key: '', rep: null as RigReport | null };
function beams(d: Doc): RigReport {
  const key = JSON.stringify([d.models, d.rig, d.outputs.map((o) => [o.surfaceId, o.softEdge])]);
  if (seen.key !== key) { seen.rep = reportRig(d.models, d.rig, d.outputs); seen.key = key; }
  return seen.rep!;
}
const softOf = (o: ProjectorOutput | undefined): string => softEdgeWords(o?.softEdge);
const overlapLines = (d: Doc, rep: RigReport): string[] => {
  const name = (id: string) => q(byId(d.rig.projectors, id)?.name);
  const soft = (s: RigReport['screens'][number]) => [...new Set(s.overlaps.flatMap((o) => [o.a, o.b]))].slice(0, 20).map((id) => { const o = d.outputs.find((x) => x.surfaceId === byId(d.rig.projectors, id)?.outputId); return `${name(id)} ${softOf(o) || 'none'}${o?.blend ? ' and a solved blend' : ''}`; }).join('; ');
  return rep.screens.filter((s) => s.layers > 1).map((s) => `- on ${q(s.name)} these pictures overlap: ${s.overlaps.slice(0, 12).map((o) => `${name(o.a)} and ${name(o.b)} (${pct(o.share)} of the screen)`).join(', ')}${s.overlaps.length > 12 ? `, and ${s.overlaps.length - 12} more pairs` : ''}. Soft edge, as a share of each picture: ${soft(s)}`);
};
const screenLine = (s: RigReport['screens'][number]): string => `- screen ${q(s.name)}, ${m2(s.size[0])} x ${m2(s.size[1])}: ${s.layers ? `${pct(s.covered)} of it gets light, ${Math.round(s.lux.min)} to ${Math.round(s.lux.max)} lux on white, pixels of ${s.pixelMm.min.toFixed(1)} to ${s.pixelMm.max.toFixed(1)} mm, ${s.stretch < 1.02 ? 'no distortion' : `a pixel up to ${s.stretch.toFixed(2)} times longer than wide`}${s.clearFrom ? `; a person ${m2(s.clearFrom)} or more from it throws no shadow on it` : ''}` : 'no placed projector lights it'}`;
function rigLines(d: Doc): string[] {
  const rep = beams(d);
  return [...d.rig.projectors.map((p) => {
    const m = rep.machines.find((x) => x.id === p.id), where = `at ${at(p.position)}, hung ${p.mount === 'ceiling' ? 'upside down' : 'upright'}${p.wrap ? `; PLANNED, in the simulation only: its picture follows the model ${q(byId(d.models, p.wrap.modelId)?.name ?? 'that is no longer there')}, its overlaps are evened out there instead of by a soft edge${movedSince(p) ? ', and it was MOVED since, so the picture no longer fits until the person presses Fit the pictures again' : ''}` : ''}`;
    return m ? `- placed projector ${q(p.name)}: ${m.model} with the lens ${m.lens}${m.lumens ? `, ${m.lumens} lumens` : ''}, ${where}; picture ${m2(m.picture[0])} x ${m2(m.picture[1])} from ${m2(m.throwDist)}; lights ${m.lights.map(q).join(', ') || 'no screen'}; lens shift used: ${pct(m.shiftUsed[0])} sideways, ${pct(m.shiftUsed[1])} up or down of what the lens can`
      : `- placed projector ${q(p.name)}, ${where}: ${p.visible ? 'its model is not in the project' : 'hidden, so it is not counted'}`;
  }), ...rep.screens.map(screenLine), ...overlapLines(d, rep), ...(rep.unseen.length ? [`Not calculated, because only flat screens are: ${rep.unseen.map(q).join(', ')}`] : [])];
}
function rigFaults(d: Doc, faults: string[], maybe: string[]): void {
  if (!d.rig.projectors.length) return;
  const rep = beams(d);
  for (const n of rep.unknown) faults.push(`The model of the placed projector ${q(n)} is not in the project.`);
  for (const [a, b] of rep.touching) faults.push(`The placed projectors ${q(a)} and ${q(b)} stand in each other, or nearer than 10 cm.`);
  for (const m of rep.machines) {
    for (const b of m.blockedBy) faults.push(`The body of ${q(b.name)} stands in the light of ${q(m.name)}: ${b.share < 0.01 ? 'under 1%' : pct(b.share)} of its picture is lost.`);
    const own = byId(d.rig.projectors, m.id);
    if (own?.wrap) { if (movedSince(own)) maybe.push(`The placed projector ${q(m.name)} was moved since its picture was fitted on the model, so the picture no longer fits.`); }
    else if (!m.lights.length) maybe.push(`The light of the placed projector ${q(m.name)} falls on no flat screen.`);
    if (Math.max(...m.shiftUsed) > 1.001) faults.push(`The placed projector ${q(m.name)} needs more lens shift than its lens has.`);
  }
  for (const s of rep.screens) {
    if (!s.layers) { maybe.push(`No placed projector lights the screen ${q(s.name)}.`); continue; }
    for (const o of s.overlaps) {
      const [a, b] = [o.a, o.b].map((id) => { const p = byId(d.rig.projectors, id); return { n: q(p?.name), o: d.outputs.find((x) => x.surfaceId === p?.outputId) }; });
      if (a.o && b.o && !softOf(a.o) && !softOf(b.o) && !a.o.blend && !b.o.blend) maybe.push(`The pictures of ${a.n} and ${b.n} overlap on ${q(s.name)} without a soft edge or a blend, so the wall is brighter there.`);
    }
    if (s.covered < 0.999) maybe.push(`${(100 - s.covered * 100).toFixed(1)}% of the screen ${q(s.name)} gets no light.`);
    if (s.pixelMm.max > s.pixelMm.min * 1.1) maybe.push(`The pixels on ${q(s.name)} are uneven: ${s.pixelMm.min.toFixed(1)} to ${s.pixelMm.max.toFixed(1)} mm.`);
    if (s.stretch > 1.1) maybe.push(`A projector looks at ${q(s.name)} at a slant, and a pixel is up to ${s.stretch.toFixed(2)} times longer than wide. Lens shift instead of a tilt avoids that.`);
  }
  const lit = rep.screens.filter((s) => s.layers), big = Math.max(...lit.map((s) => s.pixelMm.max)), small = Math.min(...lit.map((s) => s.pixelMm.min));
  if (lit.length > 1 && big > small * 1.1 && lit.every((s) => s.pixelMm.max <= s.pixelMm.min * 1.1)) maybe.push(`The screens do not have the same pixel size: ${small.toFixed(1)} to ${big.toFixed(1)} mm.`);
}
/** Plans, and changes nothing: which machines do it, and where they go. */
function design(deps: ShowToolDeps, a: Record<string, unknown>): string {
  const n = (k: string, or: number): number => { const v = a[k] == null || a[k] === '' ? or : Number(a[k]); if (!(v > 0 && v <= 200)) throw new Error(`${k} must be a number of metres, above 0. Example: {"width":10,"depth":10,"height":4}`); return v; };
  const own = docOf(deps.project(), deps.calibrator).rig.models, models: ProjectorModelSpec[] = [...SHIPPED_PROJECTORS, ...own.filter((m) => !SHIPPED_PROJECTORS.some((s) => s.id === m.id))];
  const width = n('width', NaN), height = n('height', NaN), wish = { minLux: a.lux == null ? 300 : Number(a.lux) || 0, maxPixelMm: a.pixel == null ? 4 : Number(a.pixel) || Infinity };
  const what = `at least ${wish.minLux} lux from one machine on white, pixels of at most ${wish.maxPixelMm} mm`, none = `No projector in the library does this with ${what}. Allow less light or larger pixels: {"lux":150,"pixel":6}`;
  if (a.depth == null) {
    const l = findSetups(models, { width, height, nearest: 1, farthest: n('distance', 200), ...wish });
    return l.length ? `A flat screen of ${m2(width)} x ${m2(height)}, lens level with its middle, ${what}. ${l.length} ways are found, the fewest machines first:\n${l.slice(0, 8).map((s) => `- ${s.cols * s.rows} x ${s.model.maker} ${s.model.name}, ${s.model.lumens} lumens, lens ${s.lens.name}: ${s.cols} side by side, ${s.rows} high, ${m2(s.distance)} from the screen, each picture ${m2(s.picture[0])} x ${m2(s.picture[1])}, ${Math.round(s.lux)} lux, pixels ${s.pixelMm.toFixed(1)} mm`).join('\n')}` : none;
  }
  const room: Room = { width, depth: n('depth', NaN), height }, lens = n('lensHeight', height + 0.25), b = bestRoom(models, room, lens, wish);
  if (!b) return none;
  const { setup: s, total, plan: p, faults: bad, others: l } = b;
  return `Four walls and the floor of a room of ${m2(room.width)} x ${m2(room.depth)}, walls ${m2(height)} high, ${what}. All machines have one setting and look square at their surface, so nothing is distorted and the pixels are even.\nWays, the fewest machines first:\n${l.slice(0, 5).map((x) => `- ${x.total} x ${x.setup.model.maker} ${x.setup.model.name}, ${x.setup.model.lumens} lumens, lens ${x.setup.lens.name}: ${Math.round(x.setup.lux)} lux, pixels ${x.setup.pixelMm.toFixed(1)} mm`).join('\n')}\n`
    + `${bad.length ? 'The best' : 'The first that can be built'}, ${total} x ${s.model.maker} ${s.model.name} with ${s.lens.name}, each ${m2(s.distance)} from its surface. It needs ${m2(p.ceiling)} of free height. Middle of the floor = 0, 0; north = -z:\n${p.projectors.map((x) => `- ${q(x.name)} at ${at(x.position)}`).join('\n')}\n${bad.length ? `FAULTS in this plan: ${bad.join('; ')}.` : 'Calculated: every surface is lit, no machine stands in the light of another.'} A person on the floor always throws a shadow on the floor. Nothing was changed in the project.`;
}

// ── propose ──
/** What `check` finds about a rig, for the card of a proposal. */
const faultsOf = (outputs: ProjectorOutput[]) => (d: Desk): string[] => {
  const faults: string[] = [], maybe: string[] = []; rigFaults({ ...docOf({} as ProjectData), models: d.models, rig: d.rig, outputs } as Doc, faults, maybe); return [...faults, ...maybe];
};
function propose(k: NonNullable<ShowToolDeps['desk']>, a: Record<string, unknown>): string {
  const input = k.input(), read = k.wasRead(), now = deskMark(input);
  if (read === null) throw new Error('Read the project first: call look with {"what":"rig"}. Then propose.');
  if (read !== now) throw new Error('The project was changed since you read it. Call look with {"what":"rig"} again, then propose what still fits.');
  const before = k.waiting(), p = makeProposal(input, a.edits, faultsOf(input.outputs)); k.show(p);
  return [`SHOWN to the person as a card in ArtLux, and NOTHING HAS CHANGED yet. Only they can press Accept or Refuse. Do not say that it is done.${before ? ' It takes the place of the proposal that was waiting.' : ''}`,
    ...p.lines.slice(0, 40).map((l) => `- ${l}`), ...(p.rows.length ? ['The light, now and after, with soft edges where pictures overlap:', ...p.rows.slice(0, 30).map((r) => `- ${q(r.screen)}: ${r.before} -> ${r.after}`)] : []),
    p.faults.length ? `NEW OR WORSE FAULTS, tell them to the person: ${p.faults.length}\n${p.faults.slice(0, 15).map((f) => `- ${f}`).join('\n')}` : 'It brings no new fault and makes none worse.',
    'Not in a proposal: outputs and their displays (the person presses "Fit the pictures" in the Projectors list), calibration, and saving.'].join('\n');
}

// ── look ─────────────────────────────────────────────────────────────────────────────────────────────

interface Part { count(d: Doc): number; names(d: Doc): string[]; /** Above the lines: counts, and what holds for all. */ head?(d: Doc, deps: ShowToolDeps): string; lines(d: Doc, deps: ShowToolDeps): string[] }
const PARTS: Record<string, Part> = {
  surfaces: { count: (d) => d.surfaces.length, names: (d) => d.surfaces.map((s) => s.name), lines: (d) => d.surfaces.map((s) => `- ${q(s.name)} shows ${contentOf(s.content, d.timeline)}`) },
  fixtures: {
    count: (d) => d.fixtures.length, names: (d) => d.fixtures.map((f) => f.name),
    head: (d) => {
      const lights = d.fixtures.filter(isLight), strips = d.fixtures.filter((f) => !isLight(f));
      return [`${many(lights.length, 'light')} and ${many(strips.length, 'LED strip')}${strips.length ? ` with ${many(strips.reduce((n, f) => n + f.ledCount, 0), 'LED')}` : ''}.`,
        ...(strips.length ? [`Strips by the surface they take their colours from: ${tally(strips.map((f) => q(byId(d.surfaces, f.surfaceId)?.name ?? 'none')))}.`] : []),
        ...(lights.length ? [`Lights by model: ${tally(lights.map((f) => `${f.profileId}`))}.`] : []),
        `By controller: ${tally(d.fixtures.map((f) => (f.controllerId ? q(byId(d.controllers, f.controllerId)?.name) : 'none')))}.`].join('\n');
    },
    lines: (d, deps) => d.fixtures.map((f) => fixtureLine(d, f, deps.profiles(), d.fixtures.length <= 12)),
  },
  groups: { count: (d) => d.groups.length, names: (d) => d.groups.map((g) => g.name), lines: (d) => d.groups.map((g) => `- ${q(g.name)}, ${many(g.fixtureIds?.length ?? 0, 'fixture')}: ${(g.fixtureIds ?? []).slice(0, 40).map((i) => byId(d.fixtures, i)?.name ?? 'one that does not exist').join(', ')}`) },
  controllers: { count: (d) => d.controllers.length, names: (d) => d.controllers.map((c) => c.name), lines: (d) => d.controllers.map((c) => `- ${q(c.name)}: ${c.protocol}, first universe ${c.startUniverse ?? 0}${c.drives ? `, meant for ${c.drives === 'light' ? 'lights' : 'LED strips'}` : ''}, ${many(d.fixtures.filter((f) => f.controllerId === c.id).length, 'fixture')}`) },
  scenes: {
    count: (d) => d.scenes.length, names: (d) => d.scenes.map((s) => s.name),
    head: (d) => { const l = [...d.scenes].sort((a, b) => a.globalBrightness - b.globalBrightness); return l.length > 1 ? `Darkest: ${q(l[0]!.name)}, ${pct(l[0]!.globalBrightness)}. Brightest: ${q(l[l.length - 1]!.name)}, ${pct(l[l.length - 1]!.globalBrightness)}.` : ''; },
    lines: (d) => d.scenes.map((s) => sceneOf(d, s)),
  },
  states: {
    count: (d) => d.sm?.states.length ?? 0, names: (d) => d.sm?.states.map((s) => s.name) ?? [],
    head: (d) => `The state machine is ${d.sm?.enabled ? 'on' : 'OFF, so nothing below happens by itself'}. It starts in ${q(byId(d.sm?.states, d.sm?.initialStateId)?.name)}.`,
    lines: (d, deps) => [
      ...(d.sm?.states ?? []).map((s) => `- state ${q(s.name)} recalls ${s.sceneId ? `the scene ${q(byId(d.scenes, s.sceneId)?.name ?? 'one that does not exist')}` : 'no scene'}${s.lockSec ? `, and is not left by a delay before ${sec(s.lockSec)}` : ''}`),
      `All the ways from one state to another. There are no others:${d.sm?.transitions?.length ? '' : ' none at all.'}`,
      ...(d.sm?.transitions ?? []).map((t) => `- ${wayOf(deps, d, t)}`)],
  },
  cues: { count: (d) => d.banks.reduce((n, b) => n + (b.cues?.length ?? 0), 0), names: (d) => d.banks.flatMap((b) => (b.cues ?? []).map((c) => c.name)), lines: (d) => d.banks.flatMap((b) => (b.cues ?? []).map((c) => cueOf(b, c))) },
  timeline: { count: (d) => d.timeline?.clips?.length ?? 0, names: (d) => (d.timeline?.clips ?? []).map((c) => c.name), lines: (d) => [`The main timeline: ${timelineOf(d, d.timeline)}`, ...(d.scenes.length ? ['Each scene has a timeline of its own too: look at the scene.'] : [])] },
  audio: {
    count: (d) => d.audio?.clips?.length ?? 0, names: (d) => (d.audio?.clips ?? []).map((c) => c.name),
    lines: (d) => (d.audio?.clips ?? []).map((c) => `- ${q(c.name)} on the track ${q(byId(d.audio?.tracks, c.trackId)?.name)}, from ${sec(c.start)} to ${sec(c.start + c.duration)}${c.mute ? ', muted' : ''}: file ${file(c.path)}. It goes on through scene changes.`),
  },
  outputs: { count: (d) => d.outputs.length, names: (d) => d.outputs.map((o) => o.name ?? byId(d.surfaces, o.surfaceId)?.name ?? ''), lines: (d) => d.outputs.map((o) => `- projector ${q(o.name ?? byId(d.surfaces, o.surfaceId)?.name)} shows the surface ${q(byId(d.surfaces, o.surfaceId)?.name ?? 'one that does not exist')}: switched ${o.enabled ? 'on' : 'OFF'}, ${o.displayId === null ? 'no display chosen' : 'a display is chosen'}; ${softOf(o) ? `soft edge, as a share of its picture: ${softOf(o)}` : 'no soft edge'}${o.blend ? '; a solved blend' : ''}`) },
  zones: { count: (d) => d.zones.length, names: (d) => d.zones.map((z) => z.name), lines: (d) => d.zones.map((z) => `- ${q(z.name)} on ${z.surface === 'SOL' ? 'the floor' : z.surface === 'MUR' ? 'the wall' : z.surface}, from ${many(z.minBlobs ?? 1, 'person', 'people')}`) },
  schedule: {
    count: (d) => d.schedule.length, names: (d) => d.schedule.map((s) => s.name ?? s.time ?? ''),
    lines: (d) => d.schedule.map((s) => `- ${q(s.name ?? 'entry')} at ${s.time}, ${s.days?.length ? s.days.map((x) => DAYS[x]).join(', ') : 'every day'}${s.enabled === false ? ', switched OFF' : ''}: ${JSON.stringify(s.action)}`),
  },
  assets: { count: (d) => d.assets.length, names: (d) => d.assets.map((a) => a.name), lines: (d) => d.assets.map((a) => `- ${a.type} ${q(a.name)}${a.durationSec ? `, ${sec(a.durationSec)}` : ''}${a.width ? `, ${a.width} x ${a.height}` : ''}`) },
  rig: {
    count: (d) => d.rig.projectors.length, names: (d) => d.rig.projectors.map((p) => p.name),
    head: (d) => `Real projectors placed in the 3D scene. By model: ${tally(beams(d).machines.map((m) => `${m.model} with ${m.lens}`)) || 'unknown'}. The light is calculated, not measured.`, lines: rigLines,
  },
  models: { count: (d) => d.models.length, names: (d) => d.models.map((m) => m.name ?? ''), lines: (d) => d.models.map((m) => `- 3D object ${q(m.name)} (${m.kind ?? 'mesh'}${m.kind === 'plane' ? `, ${m2((16 / 9) * (m.scaleXYZ?.[0] ?? m.scale))} x ${m2(m.scaleXYZ?.[1] ?? m.scale)}` : ''}), at ${at(m.position)}${m.visible === false ? ', hidden' : ''}${m.surfaceId ? `, shows the surface ${q(byId(d.surfaces, m.surfaceId)?.name)}` : ''}`) },
};
const CALIBRATOR_PARTS = ['surfaces', 'outputs', 'rig', 'models', 'assets'];
const partsOf = (deps: ShowToolDeps): Record<string, Part> => (deps.calibrator ? Object.fromEntries(CALIBRATOR_PARTS.map((k) => [k, PARTS[k]!])) : PARTS);
/** Letters of one page: with the rest of a chat it must fit a small model. */
const PAGE = 9000;
function page(what: string, all: string[], from: number): string {
  let i = from, n = 0;
  while (i < all.length && (i === from || n + all[i]!.length < PAGE)) n += all[i++]!.length + 1;
  const body = all.slice(from, i).join('\n');
  return i >= all.length && !from ? body : `${body}\n[These are ${from + 1} to ${i} of ${all.length} lines.${i < all.length ? ` The next: {"what":"${what}","from":${i + 1}}, or ask for one thing by its name.` : ''}]`;
}

function look(deps: ShowToolDeps, args: Record<string, unknown>): string {
  const d = docOf(deps.project(), deps.calibrator), asked = typeof args.what === 'string' ? args.what.trim() : '', w = asked.toLowerCase();
  const parts = partsOf(deps);
  if (!w || w === 'all' || w === 'project') {
    return `An ArtLux project${deps.calibrator ? ', open in ArtLux Calibrator. Lights, scenes, states and sound are not shown here: ArtLux Show has them' : `, brightness ${pct(d.brightness)}`}.\n${Object.entries(parts).map(([k, p]) => { const n = p.count(d), names = p.names(d); return `${k}: ${k === 'timeline' ? `${sec(d.timeline?.duration)}, ${many(n, 'clip')}` : n ? `${n} (${names.slice(0, 20).join(', ')}${n > 20 ? ', …' : ''})` : 'none'}`; }).join('\n')}\nFor the details, look again with one of these words or with a name: {"what":"${deps.calibrator ? 'outputs' : 'states'}"}`;
  }
  const key = Object.keys(PARTS).find((k) => k === w || k === `${w}s`) ?? ({ lights: 'fixtures', light: 'fixtures', strips: 'fixtures', leds: 'fixtures', 'state machine': 'states', transitions: 'states', projectors: 'outputs', videos: 'assets', media: 'assets', sound: 'audio', clips: 'timeline' } as Record<string, string>)[w];
  const part = w.startsWith('projector') && d.rig.projectors.length ? 'rig' : key;
  if (part && !parts[part]) return `ArtLux Calibrator does not show ${part}. Open the project in ArtLux Show for that.`;
  if (part) {
    const key = part, p = PARTS[key]!, lines = p.lines(d, deps);
    if (!p.count(d) && key !== 'timeline') return `This project has no ${key}.`;
    const from = Math.max(0, Math.floor(Number(args.from) || 1) - 1);
    if (from >= lines.length) return `There are only ${lines.length} lines in ${key}.`;
    return `${key}: ${p.count(d)} in all.\n${p.head ? `${p.head(d, deps)}\n` : ''}${page(key, lines, from)}`;
  }
  const is = (n: string | undefined): boolean => (n ?? '').trim().toLowerCase() === w, profiles = deps.profiles();
  const found = [
    ...d.fixtures.filter((f) => is(f.name)).map((f) => fixtureLine(d, f, profiles, true)),
    ...d.surfaces.filter((s) => is(s.name)).map((s) => `- surface ${q(s.name)} shows ${contentOf(s.content, d.timeline)}; ${many(d.fixtures.filter((f) => !isLight(f) && f.surfaceId === s.id).length, 'LED strip')} take colours from it`),
    ...d.groups.filter((g) => is(g.name)).map((g) => `- group ${q(g.name)}, ${many(g.fixtureIds?.length ?? 0, 'fixture')}: ${(g.fixtureIds ?? []).map((i) => byId(d.fixtures, i)?.name).join(', ')}`),
    ...d.scenes.filter((s) => is(s.name)).map((s) => sceneOf(d, s)),
    ...(d.sm?.states ?? []).filter((s) => is(s.name)).map((s) => `- state ${q(s.name)}. All the ways into it and out of it:${d.sm!.transitions.filter((t) => t.from === s.id || t.to === s.id || t.fromAny).map((t) => `\n  ${wayOf(deps, d, t)}`).join('') || ' none.'}`),
    ...d.controllers.filter((c) => is(c.name)).map((c) => `- controller ${q(c.name)}: ${c.protocol}; fixtures: ${d.fixtures.filter((f) => f.controllerId === c.id).slice(0, 60).map((f) => f.name).join(', ') || 'none'}`),
    ...d.outputs.filter((o) => is(o.name)).map(() => PARTS.outputs!.lines(d, deps).find((l) => l.toLowerCase().includes(`projector "${w}"`)) ?? ''),
    ...d.banks.flatMap((b) => (b.cues ?? []).filter((c) => is(c.name)).map((c) => cueOf(b, c))),
    ...(['rig', 'zones', 'assets', 'models', 'audio'] as const).flatMap((k) => PARTS[k]!.names(d).flatMap((n, i) => (is(n) ? [PARTS[k]!.lines(d, deps)[i]!] : []))),
  ].filter(Boolean);
  if (found.length) return found.join('\n');
  const near = Object.values(parts).flatMap((p) => p.names(d)).filter((n) => n && (n.toLowerCase().includes(w) || w.includes(n.toLowerCase())));
  throw new Error(`Nothing in this project is called ${q(asked)}.${near.length ? ` Near it: ${[...new Set(near)].slice(0, 10).map(q).join(', ')}.` : ''} The parts are: ${Object.keys(parts).join(', ')}.`);
}

// ── check ────────────────────────────────────────────────────────────────────────────────────────────

async function check(deps: ShowToolDeps): Promise<string> {
  const p = deps.project(), d = docOf(p, deps.calibrator), profiles = deps.profiles(), def = deps.defaults(), faults: string[] = [], maybe: string[] = [];
  const fx = (id: string): string => { const f = byId(d.fixtures, id)!; return `${q(f.name)} (${channels(f, profiles)})`; };
  for (const [a, b] of findCollisions(fixtureSpans(d.fixtures, d.controllers, def, profiles))) faults.push(`${fx(a)} and ${fx(b)} use the same channels, so each reacts to the values of the other.`);
  for (const x of crossKindPatches(d.fixtures, d.controllers)) maybe.push(`${q(byId(d.fixtures, x.fixtureId)?.name)} is a ${x.fixture === 'light' ? 'light' : 'LED strip'}, and its controller ${q(byId(d.controllers, x.controllerId)?.name)} is meant for ${x.drives === 'light' ? 'lights' : 'LED strips'}.`);
  const wires = new Map<string, Set<number>>();
  for (const f of d.fixtures) {
    const c = byId(d.controllers, f.controllerId);
    if (f.controllerId && !c) faults.push(`${q(f.name)} names a controller that does not exist.`);
    if (isLight(f) && !fixtureFootprint(f, profiles)) faults.push(`The profile of ${q(f.name)}, ${f.profileId}, is missing. It sends nothing.`);
    if (!isLight(f) && !byId(d.surfaces, f.surfaceId)) faults.push(`${q(f.name)} takes its colours from no surface that exists, so it stays dark.`);
    if (c && universeCapacity(c) < Infinity) { const k = destKey(resolveDest(f, c, def)); wires.set(k, (wires.get(k) ?? new Set()).add(f.universe)); if (wires.get(k)!.size === universeCapacity(c) + 1) faults.push(`The controller ${q(c.name)} can send only ${many(universeCapacity(c), 'universe')}, and its fixtures need more.`); }
  }
  const off = d.outputs.filter((o) => !o.enabled && byId(d.surfaces, o.surfaceId));
  if (off.length > 3) maybe.push(`${off.length} of ${d.outputs.length} projector outputs are switched OFF, so they show nothing: ${off.slice(0, 20).map((o) => o.name ?? byId(d.surfaces, o.surfaceId)?.name).join(', ')}.`);
  for (const o of d.outputs) {
    const n = q(o.name ?? byId(d.surfaces, o.surfaceId)?.name);
    if (!byId(d.surfaces, o.surfaceId)) faults.push(`The projector ${n} shows a surface that does not exist.`);
    else if (!o.enabled) { if (off.length <= 3) maybe.push(`The projector ${n} is switched OFF, so it shows nothing${o.displayId === null ? '. It also has no display chosen' : ''}.`); }
    else if (o.displayId === null) faults.push(`The projector ${n} is on, but has no display chosen, so it shows nothing.`);
  }
  rigFaults(d, faults, maybe);
  if (!d.scenes.length && !(deps.calibrator && list(p.scenes).length)) for (const s of d.surfaces) if (!s.content || s.content.type === 'NONE') maybe.push(`The surface ${q(s.name)} shows nothing.`);
  // NOT a fault: a cue bank's cell for a deleted scene. The cue panel drops it by itself (CueBankPanel), and old files are full of them.
  if (d.sm) {
    const { states, transitions } = d.sm, name = (id: string): string => q(byId(states, id)?.name);
    if (!d.sm.enabled) maybe.push('The state machine is OFF: no state changes by itself.');
    for (const t of transitions) {
      const way = `The way ${t.fromAny ? 'from any state' : name(t.from)} -> ${name(t.to)}`, tl = byId(d.scenes, byId(states, t.from)?.sceneId)?.timeline ?? d.timeline;
      if (!byId(states, t.to) || (!t.fromAny && !byId(states, t.from))) { faults.push(`${way} leads from or to a state that does not exist.`); continue; }
      if (t.trigger.kind === 'plugin') {
        const e = deps.explain(t.trigger);
        if (!e) faults.push(`${way} waits for a trigger that this app does not have (${t.trigger.source}), so it never happens.`);
        else if (e.missing.length) faults.push(`${way} waits for something that does not exist: ${e.text}. So it never happens.`);
      }
      if (t.fromAny) continue;
      if (t.trigger.kind === 'onTimelineEnd' && tl?.loop) faults.push(`${way} waits for the end of a timeline that loops, so it never happens. Loop must be off in ${name(t.from)}.`);
      // By hand it still works: the guard holds only what happens by itself (stateMachine.ts).
      if (t.requireEnd && t.trigger.kind !== 'manual' && (tl?.loop || !tl?.holdAtEnd)) faults.push(`${way} waits until the timeline of ${name(t.from)} has finished, but that timeline ${tl?.loop ? 'loops' : 'does not hold at its end'}, so it never happens by itself. It needs Loop off and Hold at end on.`);
    }
    const anywhere = transitions.some((t) => t.fromAny);
    for (const s of states) {
      if (!anywhere && !transitions.some((t) => t.from === s.id)) faults.push(`The state ${q(s.name)} has no way out: once there, the show stays there.`);
      if (s.id !== d.sm.initialStateId && !transitions.some((t) => t.to === s.id) && !s.osc) maybe.push(`No way leads to the state ${q(s.name)}.`);
      if (s.sceneId && !byId(d.scenes, s.sceneId)) faults.push(`The state ${q(s.name)} recalls a scene that does not exist.`);
    }
  }
  // Every file the document names, from the one list that also collects and relinks them.
  const paths = new Set<string>();
  mapAssetPaths(p, (x) => { if (isFilePath(x)) paths.add(x); return x; });
  const l = [...paths].slice(0, 2000), there = await deps.exists(l).catch(() => null);
  if (there) { const gone = l.filter((_, i) => there[i] === false).map(file); if (gone.length) faults.push(`${many(gone.length, 'file is', 'files are')} missing on this PC: ${[...new Set(gone)].slice(0, 20).join(', ')}.`); }
  const some = (title: string, x: string[]): string => (x.length ? `${title}: ${x.length}\n${x.slice(0, 30).map((t) => `- ${t}`).join('\n')}${x.length > 30 ? `\nand ${x.length - 30} more` : ''}` : '');
  return [some('Faults', faults), some('Perhaps meant so', maybe), `${faults.length || maybe.length ? '' : 'No fault found. '}Not checked: ${deps.calibrator ? 'the calibration itself (call the tool calibration for that), lights, scenes and states, ' : ''}if devices, projectors and the network really answer${there ? '' : ', and if the files are there'}.`].filter(Boolean).join('\n');
}

// ── find ─────────────────────────────────────────────────────────────────────────────────────────────

const words = (s: string): string[] => [...new Set(s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2 && !/^(the|and|for|how|does|with|that|this|from|into|when|what|can|set|use|artlux)$/.test(w)))];
/** All words, or the best share of them: a model asks in six words, and the app's own search wants each of them. */
function best<T>(items: readonly T[], text: (t: T) => [head: string, body: string], ws: string[], most: number): T[] {
  return items.map((t) => { const [h, b] = text(t).map((x) => x.toLowerCase()) as [string, string]; const hit = ws.filter((w) => h.includes(w) || b.includes(w)).length; return { t, hit, s: hit * 10 + ws.filter((w) => h.includes(w)).length * 6 }; })
    .filter((x) => x.hit >= Math.max(1, Math.ceil(ws.length * 0.6))).sort((a, b) => b.s - a.s).slice(0, most).map((x) => x.t);
}
async function find(deps: ShowToolDeps, args: Record<string, unknown>): Promise<string> {
  const asked = typeof args.words === 'string' ? args.words : '', ws = words(asked);
  if (!ws.length) throw new Error('Send a few English words: {"words":"soft edge projector overlap"}');
  const d = docOf(deps.project(), deps.calibrator), out: string[] = [];
  const here = Object.entries(partsOf(deps)).flatMap(([k, p]) => p.names(d).filter((n) => n && ws.every((w) => n.toLowerCase().includes(w))).map((n) => `${q(n)} (${k})`));
  if (here.length) out.push(`In this project: ${[...new Set(here)].slice(0, 15).join(', ')}.`);
  const effects = deps.calibrator ? [] : EFFECT_NAMES.filter((n) => ws.some((w) => n.toLowerCase().includes(w)));
  if (effects.length) out.push(`Effects of the app: ${effects.join(', ')}.`);
  const lights = best(deps.calibrator ? [] : await deps.library().catch(() => []), (x) => [`${x.manufacturer} ${x.model} ${(x.aliases ?? []).join(' ')}`, ''], ws, 6).map((x) => `${x.manufacturer} ${x.model} (modes: ${x.modes.slice(0, 6).map((m) => `${m.name}, ${m.footprint} channels`).join('; ')})`);
  if (lights.length) out.push(`In the fixture library: ${lights.join('. ')}.`);
  const beamers = best([...SHIPPED_PROJECTORS, ...d.rig.models.filter((m) => !SHIPPED_PROJECTORS.some((x) => x.id === m.id))], (m) => [`${m.maker} ${m.name} ${m.name.replace(/[^a-z0-9]/gi, '')}`, `video projector lens lenses ${m.lenses.map((x) => x.name).join(' ')}`], ws.filter((w) => !/^(video|projectors?|lens(es)?)$/.test(w)).length ? ws : [], 6).map((m) => `${m.maker} ${m.name} (${m.lumens ? `${m.lumens} lumens, ` : ''}${m.chip.join(' x ')} pixels, lenses: ${m.lenses.slice(0, 12).map((x) => x.name).join(', ')})`);
  if (beamers.length) out.push(`In the projector library: ${beamers.join('. ')}.`);
  for (const h of best(deps.help(), (x) => [`${x.title} ${(x.keywords ?? []).join(' ')}`, `${x.short} ${x.body ?? ''}`], ws, 3)) out.push(`Control ${q(h.title)}${h.group ? ` (${h.group})` : ''}${h.shortcut ? `, key ${h.shortcut}` : ''}: ${(h.body ?? h.short).slice(0, 700)}`);
  const all = (await deps.manual().catch(() => [])).filter((c) => c.audience !== 'contributor');
  const exact = searchDocs(all, asked, 3).map((h) => h.chunk), pages = [...exact, ...best(all, (c) => [`${c.doc} ${c.heading}`, c.text], ws, 3)];
  for (const c of [...new Map(pages.map((c) => [c.id, c])).values()].slice(0, 3)) out.push(`Manual, ${q(c.doc)}, ${q(c.heading || 'beginning')}: ${c.text.slice(0, 1300)}`);
  return out.length ? out.join('\n\n') : `Nothing is found for ${q(asked)}. Try other English words, or fewer.`;
}

// ── now ──────────────────────────────────────────────────────────────────────────────────────────────

function nowOf(deps: ShowToolDeps): string {
  const n = deps.now(), d = docOf(deps.project(), deps.calibrator), st = byId(d.sm?.states, n.stateId);
  return [
    n.booting ? 'The show is still loading its files.' : n.playing ? (n.held ? 'The show plays; the timeline of this state has ended and holds its last frame.' : 'The show plays.') : 'The show stands still: nobody has pressed play.',
    `Timeline at ${sec(n.playhead)} of ${sec(n.duration)}. Show clock at ${sec(n.showTime)}.`,
    !d.sm ? 'This project has no state machine.' : !d.sm.enabled ? 'The state machine is OFF.' : st ? `State ${q(st.name)} since ${Math.round(n.stateSec)} s. Ways out of it:${d.sm.transitions.filter((t) => t.from === st.id || (t.fromAny && t.to !== st.id)).map((t) => `\n  ${wayOf(deps, d, t)}`).join('') || ' none.'}` : 'No state is active yet.',
    n.sceneId ? `Scene ${q(byId(d.scenes, n.sceneId)?.name)}.` : 'No scene was recalled.',
    `Brightness ${pct(d.brightness)}. Projectors switched on: ${d.outputs.filter((o) => o.enabled).length} of ${d.outputs.length}.`,
    n.fps ? `The editor draws ${Math.round(n.fps)} pictures a second; the slowest 1% take ${Math.round(n.frameP99)} ms; ${many(n.longFrames, 'late picture')} in the last seconds.` : 'The frame rate is not measured yet.',
  ].join('\n');
}

export function createShowTools(deps: ShowToolDeps): AssistantTool[] {
  const text = (description: string) => ({ type: 'string', description }), num = (description: string) => ({ type: 'number', description });
  const tools: AssistantTool[] = [
    { name: 'look', title: 'Look', description: 'Reads the open project. Without words: a short list of all there is. With `what`: the details of one part (surfaces, fixtures, groups, controllers, scenes, states, cues, timeline, audio, outputs, rig = projectors placed in 3D and the light on each screen, zones, schedule, assets, models), or of one thing by its name. Example: {"what":"states"}',
      inputSchema: { type: 'object', properties: { what: text('A part, or the name of a thing'), from: { type: 'integer', description: 'For a long list: the line to begin with' } } }, run: (a) => look(deps, a) },
    { name: 'check', title: 'Check', description: 'Looks for faults in the open project: channels used twice, missing files, zones, scenes or profiles, states with no way out, ways that can never happen, projectors switched off, placed projectors that block each other, leave a screen dark or distort. Call it first when something does not work. Example: {}',
      inputSchema: { type: 'object', properties: {} }, run: () => check(deps) },
    { name: 'find', title: 'Find', description: 'Searches the manual and the controls of the app (how something is done), the effects, and the libraries of stage lights and video projectors. English words, a few. Example: {"words":"soft edge projector overlap"}',
      inputSchema: { type: 'object', properties: { words: text('A few English words') }, required: ['words'] }, run: (a) => find(deps, a) },
    { name: 'design', title: 'Design', description: 'Calculates which video projectors light a screen or a whole room, and where each one goes. In metres. A flat screen: width, height, and `distance` = the most there is in front of it. A room with four walls and a floor: width, depth, height. It changes nothing. Example: {"width":10,"depth":10,"height":4}',
      inputSchema: { type: 'object', properties: { width: num('Metres'), height: num('Metres'), depth: num('Metres, only for a room'), distance: num('Metres, only for one screen'), lensHeight: num('Room: height of the lenses'), lux: num('The least light on white, 300 if left out'), pixel: num('The largest pixel in mm, 4 if left out') }, required: ['width', 'height'] }, run: (a) => design(deps, a) },
    { name: 'now', title: 'Now', description: 'What happens at this moment: does the show play, in which state and scene is it, what can come next, how smooth is it. Example: {}',
      inputSchema: { type: 'object', properties: {} }, run: () => nowOf(deps) },
  ];
  const k = deps.desk;
  if (k) {
    // What became of the last proposal is told with the next reading, and a reading is what the next proposal is made for.
    for (const t of tools) if (t.name === 'look' || t.name === 'check') { const run = t.run; t.run = async (a) => { const r = await run(a), l = k.takeLast(); k.setRead(deskMark(k.input())); return l ? `${l}\n${r}` : r; }; }
    const n = { type: 'number' }, s = { type: 'string' };
    tools.push({ name: 'propose', title: 'Propose', proposes: true, description: 'Proposes changes to the placed projectors, people, flat screens and light of the 3D scene. The person sees a card and accepts or refuses. Call look first. Metres and degrees; y = height; wall picture to face: turn 0 looks to -z, 90 to -x, tilt -90 down. With `screen`, a projector is put square in front of it: give only distance, pictureWidth and y. fill_screen: as many projectors as a screen needs. room: four walls and a floor with their projectors. Example: {"edits":[{"do":"add_projector","model":"PT-RZ14K","screen":"Wall","distance":8,"pictureWidth":5}]}',
      inputSchema: { type: 'object', required: ['edits'], properties: { edits: { type: 'array', items: { type: 'object', required: ['do'], properties: {
        do: { type: 'string', enum: [...EDITS] }, name: s, rename: s, model: s, lens: s, screen: s, x: n, y: n, z: n, turn: n, tilt: n, distance: n, pictureWidth: n, shiftUp: { ...n, description: 'Percent' }, shiftRight: n, hung: { type: 'boolean' },
        width: n, height: n, depth: n, lux: n, pixel: n, floor: { type: 'boolean' }, reflect: n, ambient: n } } } } }, run: (a) => propose(k, a) });
  }
  if (!deps.calibrator) return tools;
  const say: Record<string, string> = {
    look: 'Reads the open project. Without words: a short list of all there is. With `what`: the details of one part (surfaces, outputs, rig = projectors placed in 3D and the light on each screen, models, assets), or of one thing by its name. Example: {"what":"rig"}',
    check: 'Looks for faults in the open project: missing files, outputs without a display, placed projectors that block each other, leave a screen dark or distort. For the calibration itself call calibration. Example: {}',
    find: 'Searches the manual and the controls of the app (how something is done), and the library of video projectors. English words, a few. Example: {"words":"manual calibration points"}',
  };
  // Nothing plays a show here, so there is no `now`.
  return tools.filter((t) => t.name !== 'now').map((t) => ({ ...t, description: say[t.name] ?? t.description }));
}
