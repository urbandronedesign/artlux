// WHAT AN ASSISTANT MAY PROPOSE TO THE PROJECT, as pure edits on a COPY of the placed projectors and the flat screens.
//
// Nothing here touches the document. App applies what comes out, when a person presses Accept, as ONE undo step. So only what undo
// gives back may be changed here: `projectorRig` and `scene3D.models`. Outputs, displays, calibrations and files are not, and
// scripts/verify-invariants.cjs holds that border. Each edit goes through services/projectorRig.ts, the same functions as by hand.

import { nextNumberedName } from '@artlux/sdk/renderer';
import type { PlacedProjector, ProjectorModelSpec, ProjectorOutput, ProjectorRig, SceneModel } from '../../../shared/protocol';
import { defaultProjectorOutput, defaultSoftEdge, modelBindings } from '../../../shared/protocol';
import { bestRoom, faceScreen, fillScreen, findSetups, pictureLayout, reportRig, screenRay, screenSize, type RigReport, type Setup } from '../../../shared/projectionPlan';
import { resolveProjector, widthAt, zoomFor } from '../../../shared/projectorOptics';
import * as rigEdit from '../services/projectorRig';

export interface Desk { models: SceneModel[]; rig: ProjectorRig }
export interface ProposalInput extends Desk { outputs: ProjectorOutput[]; /** Models typed on this PC. */ mine: ProjectorModelSpec[]; ray: rigEdit.RayFn | null; id: () => string }
export interface Row { screen: string; before: string; after: string }
export interface Proposal extends Desk { /** Each edit in plain words. */ lines: string[]; faults: string[]; rows: Row[]; /** `deskMark` of the project it was made for. */ mark: string }

/** The state a proposal is made for. Another one: somebody has changed the project, and the proposal no longer fits. */
export const deskMark = (d: Desk): string => JSON.stringify([d.models, d.rig.projectors, d.rig.models.map((m) => m.id), d.rig.people ?? [], d.rig.light ?? null]);

const EXAMPLE = '{"edits":[{"do":"change_projector","name":"Left","z":9}]}';
export const EDITS = ['add_projector', 'change_projector', 'remove_projector', 'add_person', 'change_person', 'remove_person', 'add_screen', 'change_screen', 'remove_screen', 'light', 'fill_screen', 'room'] as const;
type Args = Record<string, unknown>;
const fail = (t: string): never => { throw new Error(t); };
const q = (s: unknown): string => `"${String(s ?? '').replace(/\s+/g, ' ').slice(0, 80)}"`;
const m2 = (v: number): string => `${+v.toFixed(2)} m`;
const same = (a: string, b: string): boolean => a.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '') === b.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

function num(a: Args, k: string, lo: number, hi: number): number | undefined {
  if (a[k] == null || a[k] === '') return undefined;
  const v = typeof a[k] === 'number' ? a[k] as number : Number(a[k]);
  return Number.isFinite(v) && v >= lo && v <= hi ? v : fail(`${k} must be a number from ${lo} to ${hi}.`);
}
const metres = (a: Args, k: string) => num(a, k, -500, 500);
const text = (a: Args, k: string): string | undefined => (typeof a[k] === 'string' && (a[k] as string).trim() ? (a[k] as string).replace(/\s+/g, ' ').trim().slice(0, 60) : undefined);
function named<T extends { name?: string }>(l: readonly T[], name: string | undefined, what: string): T {
  if (!name) return fail(`Say which ${what}: "name".`);
  const hit = l.filter((x) => same(x.name ?? '', name));
  return hit.length === 1 ? hit[0]! : fail(hit.length ? `${hit.length} have the name ${q(name)}. The person must give them different names first.` : `There is no ${what} ${q(name)}. There ${l.length ? `are: ${l.slice(0, 30).map((x) => q(x.name)).join(', ')}` : 'is none'}.`);
}
const free = (l: readonly { name?: string }[], name: string | undefined, or: string): string => (name ? (l.some((x) => same(x.name ?? '', name)) ? fail(`The name ${q(name)} is taken.`) : name) : nextNumberedName(or, l as Array<{ name: string }>));

const isScreen = (m: SceneModel): boolean => m.kind === 'plane';
const placeOf = (a: Args, old: { x: number; y: number; z: number }) => ({ x: metres(a, 'x') ?? old.x, y: metres(a, 'y') ?? old.y, z: metres(a, 'z') ?? old.z });

/** Runs the edits one after the other on a copy. Throws in words that say what to do instead; then nothing of it is proposed. */
export function runEdits(from: ProposalInput, raw: unknown): Desk & { lines: string[] } {
  const edits = Array.isArray(raw) ? raw as Args[] : fail(`edits must be a list. Example: ${EXAMPLE}`);
  if (!edits.length || edits.length > 60) fail('From 1 to 60 edits at a time.');
  let models = from.models, rig = from.rig; const lines: string[] = [];
  const library = () => rigEdit.allModels(rig, from.mine);
  const ray: rigEdit.RayFn = (o, d) => screenRay(models)(o, d) ?? from.ray?.(o, d) ?? null;
  const screen = (name: string | undefined) => named(models.filter(isScreen), name, 'flat screen');
  const modelFor = (a: Args): { model?: ProjectorModelSpec; lens?: ProjectorModelSpec['lenses'][number] } => {
    const want = text(a, 'model'), l = library();
    const model = want ? l.find((m) => same(m.name, want) || same(`${m.maker} ${m.name}`, want)) ?? fail(`The library has no projector ${q(want)}. Call find with the name of the maker.`) : undefined;
    const lens = text(a, 'lens'); if (!lens) return { model };
    const of = model ?? l.find((m) => m.id === (rig.projectors.find((p) => same(p.name, text(a, 'name') ?? ''))?.modelId)) ?? fail('Say the model too.');
    return { model, lens: of.lenses.find((x) => same(x.name, lens)) ?? fail(`${of.name} has no lens ${q(lens)}. It has: ${of.lenses.map((x) => x.name).join(', ')}.`) };
  };
  /** Model, lens, place and optics of a projector that exists in `rig`, by the words of an edit. */
  const shape = (id: string, a: Args, fresh: boolean): void => {
    const was = () => rig.projectors.find((p) => p.id === id)!, notes: string[] = [], { model, lens } = modelFor(a);
    if (model) { rig = rigEdit.withModel(rig, model); rig = rigEdit.patchProjector(rig, id, { modelId: model.id, lensId: (lens ?? model.lenses[0]!).id }, ray); } else if (lens) rig = rigEdit.patchProjector(rig, id, { lensId: lens.id }, ray);
    const patch: Partial<PlacedProjector> = {}, on = text(a, 'screen'), width = num(a, 'pictureWidth', 0.1, 200), hang = a.hung == null ? undefined : a.hung === true || a.hung === 'true';
    if (hang != null) patch.mount = hang ? 'ceiling' : 'table';
    const spec = resolveProjector(rig.models, was()) ?? fail(`The model of ${q(was().name)} is not in the project. Say a model.`);
    if (on) {
      const s = screen(on), want = width ?? screenSize(s)[0], far = num(a, 'distance', 0.1, 200);
      // No lens was named: take the one that makes this picture from this place.
      let l = spec.lens;
      const fits = (x: typeof l) => (far == null ? true : zoomFor(x, far, want) != null);
      if (!lens && !fits(l)) l = spec.model.lenses.find(fits) ?? l;
      const d = far ?? l.wide[0] * want + l.wide[1], zoom = zoomFor(l, d, want); if (zoom == null) notes.push(`its lens cannot make a picture ${m2(want)} wide from ${m2(d)}, so it takes the nearest it can`);
      const z = zoom ?? (want > widthAt(l, 0, d) ? 0 : 1), w = widthAt(l, z, d), up = metres(a, 'y'), floor = Math.abs(s.rotation.x) > 45;
      Object.assign(patch, { lensId: l.id, zoom: z, ...faceScreen(s, d, [w, (w * spec.model.chip[1]) / spec.model.chip[0]], up == null || floor ? 0 : up - s.position.y) });
      if (metres(a, 'x') != null && Math.abs(s.rotation.y % 180) < 1e-6) patch.position = { ...patch.position!, x: metres(a, 'x')! };
    } else if (['x', 'y', 'z'].some((k) => a[k] != null)) patch.position = placeOf(a, was().position);
    if (a.turn != null || a.tilt != null) patch.rotation = { x: num(a, 'tilt', -180, 180) ?? patch.rotation?.x ?? was().rotation.x, y: num(a, 'turn', -360, 360) ?? patch.rotation?.y ?? was().rotation.y, z: (patch.rotation ?? was().rotation).z };
    const up = num(a, 'shiftUp', -300, 300), right = num(a, 'shiftRight', -300, 300);
    if (up != null || right != null) { const s = patch.shift ?? was().shift; patch.shift = [right == null ? s[0] : right / 100, up == null ? s[1] : up / 100]; }
    const name = text(a, 'rename'); if (name) patch.name = free(rig.projectors, name, name);
    if (Object.keys(patch).length) rig = rigEdit.patchProjector(rig, id, patch, ray);
    if (width != null && !on) {
      const p = was(), l = resolveProjector(rig.models, p)!.lens, z = zoomFor(l, p.throwDist, width);
      if (z == null) notes.push(`its lens cannot make a picture ${m2(width)} wide from ${m2(p.throwDist)}, so it takes the nearest it can`);
      rig = rigEdit.patchProjector(rig, id, { zoom: z ?? (width > widthAt(l, 0, p.throwDist) ? 0 : 1) }, ray);
    }
    const p = was(), r = resolveProjector(rig.models, p)!, w = widthAt(r.lens, p.zoom, p.throwDist), asked = patch.shift;
    if (asked && Math.hypot(asked[0] - p.shift[0], asked[1] - p.shift[1]) > 0.002) notes.push(`its lens shifts no further than ${Math.round(p.shift[1] * 100)}% up and ${Math.round(p.shift[0] * 100)}% to the right, so the picture is not where it was asked`);
    lines.push(`${fresh ? 'Add' : 'Change'} the projector ${q(p.name)}: ${r.model.maker} ${r.model.name} with ${r.lens.name}, at x ${m2(p.position.x)}, height ${m2(p.position.y)}, z ${m2(p.position.z)}, ${p.mount === 'ceiling' ? 'hung upside down' : 'standing'}; picture ${m2(w)} x ${m2((w * r.model.chip[1]) / r.model.chip[0])} from ${m2(p.throwDist)}${notes.map((n) => `. BUT ${n}`).join('')}`);
  };
  const setups = (a: Args, run: (l: ProjectorModelSpec[], wish: { minLux: number; maxPixelMm: number }) => Setup[]): Setup[] => {
    const { model, lens } = modelFor(a), l = (model ? [model] : library()).map((m) => (lens ? { ...m, lenses: m.lenses.filter((x) => x.id === lens.id) } : m));
    // Named by the person: how bright it is then is told, and not a reason to refuse.
    return run(l, { minLux: num(a, 'lux', 0, 100000) ?? (model ? 0 : 300), maxPixelMm: num(a, 'pixel', 0.1, 1000) ?? (model ? Infinity : 4) });
  };

  for (const a of edits) {
    if (!a || typeof a !== 'object') fail(`Each edit is an object. Example: ${EXAMPLE}`);
    const name = text(a, 'name');
    switch (a.do) {
      case 'add_projector': {
        const id = from.id(), used = new Set(rig.projectors.map((p) => p.modelId));
        if (!text(a, 'model') && used.size !== 1) fail('Say the model of the new projector. Call find or design to choose one.');
        rig = rigEdit.addProjector(rig, id, free(rig.projectors, name, 'Projector'), ray, [...used][0]);
        shape(id, a, true); break;
      }
      case 'change_projector': shape(named(rig.projectors, name, 'placed projector').id, a, false); break;
      case 'remove_projector': { const p = named(rig.projectors, name, 'placed projector'); rig = rigEdit.removeProjector(rig, p.id); lines.push(`Remove the projector ${q(p.name)}`); break; }
      case 'add_person': case 'change_person': {
        const old = a.do === 'add_person' ? null : named(rig.people ?? [], name, 'person'), id = old?.id ?? from.id();
        if (!old) rig = rigEdit.addPerson(rig, id, free(rig.people ?? [], name, 'Person'));
        const now = rig.people!.find((p) => p.id === id)!; rig = rigEdit.patchPerson(rig, id, { position: placeOf(a, now.position), height: num(a, 'height', 0.5, 2.5) ?? now.height });
        const p = rig.people!.find((x) => x.id === id)!; lines.push(`${old ? 'Move' : 'Add'} the person ${q(p.name)}, ${m2(p.height)} tall, at x ${m2(p.position.x)}, z ${m2(p.position.z)}`); break;
      }
      case 'remove_person': { const p = named(rig.people ?? [], name, 'person'); rig = rigEdit.removeProjector(rig, p.id); lines.push(`Remove the person ${q(p.name)}`); break; }
      case 'light': {
        const reflect = num(a, 'reflect', 1, 100), ambient = num(a, 'ambient', 0, 100000); if (reflect == null && ambient == null) fail('light needs "reflect" (percent) or "ambient" (lux).');
        rig = rigEdit.patchLight(rig, { ...(reflect != null && { reflectance: reflect / 100 }), ...(ambient != null && { ambient }) });
        lines.push(`The surfaces reflect ${Math.round(rig.light!.reflectance * 100)}%, and the room has ${rig.light!.ambient} lux of its own`); break;
      }
      case 'add_screen': case 'change_screen': {
        const old = a.do === 'add_screen' ? null : screen(name), was = old ? screenSize(old) : [num(a, 'width', 0.05, 500) ?? fail('A new screen needs width and height.'), num(a, 'height', 0.05, 500) ?? fail('A new screen needs width and height.')];
        const w = num(a, 'width', 0.05, 500) ?? was[0]!, h = num(a, 'height', 0.05, 500) ?? was[1]!, tilt = num(a, 'tilt', -180, 180) ?? old?.rotation.x ?? 0;
        const next = {
          ...(old ?? { id: from.id(), kind: 'plane', path: '', visible: true }), name: old?.name ?? free(models, name, 'Screen'), position: placeOf(a, old?.position ?? { x: 0, y: Math.abs(tilt) > 45 ? 0 : h / 2, z: 0 }),
          rotation: { x: tilt, y: num(a, 'turn', -360, 360) ?? old?.rotation.y ?? 0, z: old?.rotation.z ?? 0 }, ...(w !== was[0] || h !== was[1] || !old ? { scale: 1, scaleXYZ: [w / (16 / 9), h, 1] } : {}),
        } as SceneModel;
        models = old ? models.map((m) => (m.id === old.id ? next : m)) : [...models, next];
        lines.push(`${old ? 'Change' : 'Add'} the flat screen ${q(next.name)}: ${m2(w)} x ${m2(h)}, middle at x ${m2(next.position.x)}, height ${m2(next.position.y)}, z ${m2(next.position.z)}`); break;
      }
      case 'remove_screen': {
        const s = screen(name), used = new Set(from.outputs.map((o) => o.surfaceId));
        if (modelBindings(s).some((b) => b.surfaceId && used.has(b.surfaceId))) fail(`The screen ${q(s.name)} shows what a projector output plays. Only the person can remove it.`);
        models = models.filter((m) => m.id !== s.id); lines.push(`Remove the flat screen ${q(s.name)}`); break;
      }
      case 'fill_screen': {
        const s = screen(text(a, 'screen') ?? name), [width, height] = screenSize(s), y = metres(a, 'y'), up = y == null ? 0 : y - s.position.y;
        const best = setups(a, (l, wish) => findSetups(l, { width, height, nearest: num(a, 'nearest', 0.1, 200) ?? 1, farthest: num(a, 'distance', 0.1, 200) ?? 200, lensAbove: up, ...wish }))[0]
          ?? fail(`No projector of the library fills ${q(s.name)} like this. Allow less light ("lux"), larger pixels ("pixel"), another height ("y") or more distance ("distance").`);
        rig = rigEdit.withModel(rig, best.model); const made = fillScreen(s, best, up), base = name && !same(name, s.name) ? name : s.name;
        made.forEach((p) => { const id = from.id(); rig = rigEdit.addProjector(rig, id, nextNumberedName(base, rig.projectors), ray, best.model.id); rig = rigEdit.patchProjector(rig, id, { ...p, modelId: best.model.id, lensId: best.lens.id }, null); });
        lines.push(`Fill the screen ${q(s.name)} with ${made.length} x ${best.model.maker} ${best.model.name} with ${best.lens.name}, ${best.cols} side by side and ${best.rows} high, ${m2(best.distance)} from it`); break;
      }
      case 'room': {
        const room = { width: num(a, 'width', 1, 200) ?? fail('A room needs width, depth and height.'), depth: num(a, 'depth', 1, 200) ?? fail('A room needs width, depth and height.'), height: num(a, 'height', 0.5, 50) ?? fail('A room needs width, depth and height.'), floor: a.floor !== false && a.floor !== 'false' };
        let b: ReturnType<typeof bestRoom> = null;
        setups(a, (l, wish) => { b = bestRoom(l, room, num(a, 'y', 0.5, 50) ?? room.height + 0.25, wish); return []; });
        const r = b as NonNullable<ReturnType<typeof bestRoom>> | null; if (!r) return fail('No projector lights this room with one setting for all. Allow less light ("lux"), larger pixels ("pixel") or another height of the lenses ("y").');
        // The plan's ids are names: a second room, or a project made by scripts/plan-room.cjs, has the same.
        const taken = [...models, ...rig.projectors].map((x) => x.name ?? ''), clash = [...r.plan.models, ...r.plan.projectors].filter((x) => taken.some((t) => same(t, x.name ?? '')));
        if (clash.length) fail(`The project has ${clash.slice(0, 4).map((x) => q(x.name)).join(', ')} already. Remove them in the same proposal first, or ask the person for an empty project.`);
        models = [...models, ...r.plan.models.map((m) => ({ ...m, id: from.id() }))];
        rig = rigEdit.embed({ ...rigEdit.withModel(rig, r.setup.model), projectors: [...rig.projectors, ...r.plan.projectors.map((p) => ({ ...p, id: from.id(), outputId: undefined }))] });
        lines.push(`Build a room of ${m2(room.width)} x ${m2(room.depth)}, walls ${m2(room.height)} high${room.floor ? ', with a picture on the floor' : ''}: ${r.plan.models.length} screens and ${r.total} x ${r.setup.model.maker} ${r.setup.model.name} with ${r.setup.lens.name}, each ${m2(r.setup.distance)} from its surface. It needs ${m2(r.plan.ceiling)} of free height`); break;
      }
      default: fail(`There is no edit ${q(a.do)}. There are: ${EDITS.join(', ')}. Example: ${EXAMPLE}`);
    }
  }
  return { models, rig, lines };
}

const said = (s: RigReport['screens'][number] | undefined): string => (!s ? 'not there' : !s.layers ? 'no light'
  : `${Math.round(s.covered * 100)}% lit, ${Math.round(s.lux.mean)} lux, pixels ${s.pixelMm.max > s.pixelMm.min * 1.05 ? `${s.pixelMm.min.toFixed(1)} to ` : ''}${s.pixelMm.max.toFixed(1)} mm`);

/** A fault without its numbers, and its largest number: "14% of the wall is dark" that becomes 11% is no new fault. Names keep their digits. */
const faultKey = (f: string): [string, number] => { let most = 0; return [f.replace(/"[^"]*"|\d+(?:\.\d+)?/g, (m) => (m[0] === '"' ? m : (most = Math.max(most, +m), '#'))), most]; };
/** The light as it will be. A machine without an output has no soft edge yet, and its overlaps would count twice: it gets the one that
 *  "Fit the pictures" will give it. */
function lightOf({ models, rig }: Desk, outputs: ProjectorOutput[]): RigReport {
  const parts = pictureLayout(models, rig).screens.flatMap((s) => s.parts), bare = new Map(rig.projectors.flatMap((p) => { const e = p.outputId ? undefined : parts.find((x) => x.projector === p.id)?.edge; return e ? [[p.id, { ...defaultProjectorOutput(`edge ${p.id}`), softEdge: { ...defaultSoftEdge(), ...e } }] as const] : []; }));
  return reportRig(models, { ...rig, projectors: rig.projectors.map((p) => (bare.has(p.id) ? { ...p, outputId: `edge ${p.id}` } : p)) }, [...outputs, ...bare.values()]);
}
/** The edits, and what they do to the light. `faultsOf`: the faults `check` would find, so that the card shows only the new ones. */
export function makeProposal(from: ProposalInput, raw: unknown, faultsOf: (d: Desk) => string[]): Proposal {
  const { models, rig, lines } = runEdits(from, raw), mark = deskMark(from);
  if (deskMark({ models, rig }) === mark) fail('These edits change nothing: the project is like this already.');
  const a = lightOf(from, from.outputs), b = lightOf({ models, rig }, from.outputs), old = new Map(faultsOf(from).map(faultKey)), rows: Row[] = [];
  for (const id of new Set([...b.screens, ...a.screens].map((s) => s.id))) {
    const x = a.screens.find((s) => s.id === id), y = b.screens.find((s) => s.id === id), before = said(x), after = said(y); if (before !== after) rows.push({ screen: (y ?? x)!.name, before, after });
  }
  return { models, rig, lines, rows, mark, faults: faultsOf({ models, rig }).filter((f) => { const [k, n] = faultKey(f), was = old.get(k); return was === undefined || n > was; }) };
}
