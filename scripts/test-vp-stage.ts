// UX3 — the VP Stage compiler's rules (plugins/virtual-production/src/vpStage.ts), on plain documents:
//   1. a Stage compiles into the primitives VP1–VP3 already read (surface, screen fields, world flags, eye, overscan);
//   2. IDEMPOTENT — compiling the compiled document plans nothing;
//   3. it touches ONLY what it names — every other surface, model and camera is byte-identical;
//   4. a hand edit is reported, never reverted by the plugin's own pass ('creates'); a missing managed piece IS recreated;
//   5. Keep (adopt) makes the Stage agree with the document, after which there is no drift;
//   6. editing releases what the Stage no longer asks for; deleting removes only what it created.
//
//   npm run test:vp-stage
import type { SceneModel, TrackedCamera, VpProjectData, VpStage } from '../shared/protocol';
import { compileStage, editStage, deleteStage, adoptStage, ensureStages, driftOf, newStage, managedCount, activeWorld, sdiOuts, normalizeStage, type StageDoc, type StagePlan, type StageSurface } from '../plugins/virtual-production/src/vpStage';
import { engineMessage } from '../plugins/virtual-production/src/vpModel';

let fails = 0;
const check = (ok: boolean, what: string, detail = ''): void => { if (!ok) fails++; console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${what}${detail ? ` — ${detail}` : ''}`); };
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));
let n = 0;
const newId = (p: string): string => `${p}-${++n}`;

const cam = (id: string, name: string): TrackedCamera => ({
  id, name, source: { kind: 'freed', port: 40000 }, axes: 'mars', delayMs: 0, predictMs: 0,
  filter: { kind: 'none', minCutoff: 1, beta: 0.007 }, nodal: { t: [0, 0, 0], r: [0, 0, 0, 1] },
  stage: { t: [0, 1.5, 3], r: [0, 0, 0, 1], scale: 1 }, lensProfileId: null,
  sensor: { widthMm: 24.89, heightMm: 18.66, resolution: [1920, 1080] }, fovDeg: 50,
});
const model = (id: string, name: string, extra: Partial<SceneModel> = {}): SceneModel => ({
  id, name, path: `${id}.glb`, position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: 1, visible: true, ...extra,
});
const surface = (id: string, name: string): StageSurface => ({ id, name, x: 0, y: 0, width: 1, height: 1, rotation: 0, zIndex: 0, content: { type: 'VIDEO', url: 'a.mp4' } });

/** Apply a plan to a document the way the plugin does through the host. */
function apply(doc: StageDoc, plan: StagePlan): StageDoc {
  let surfaces = doc.surfaces.filter((s) => !plan.removeSurfaces.includes(s.id));
  for (const u of plan.upsertSurfaces) surfaces = surfaces.some((s) => s.id === u.id) ? surfaces.map((s) => (s.id === u.id ? u : s)) : [...surfaces, u];
  const models = doc.models.map((m) => {
    const p = plan.models[m.id];
    if (!p) return m;
    const out = { ...m } as Record<string, unknown>;
    for (const [k, v] of Object.entries(p)) { if (v === undefined) delete out[k]; else out[k] = v; }
    return out as unknown as SceneModel;
  });
  return { vp: plan.vp ?? doc.vp, surfaces, models };
}
const stageOf = (doc: StageDoc, id: string): VpStage => doc.vp.stages!.find((s) => s.id === id)!;
const writes = (p: StagePlan): number => (p.vp ? 1 : 0) + p.upsertSurfaces.length + p.removeSurfaces.length + Object.keys(p.models).length;

// ── The document: one tracked camera, two screens, a world, plus things a Stage must never touch ──
const base: StageDoc = {
  vp: { cameras: [cam('cam1', 'Camera 1'), cam('other', 'Other cam')], lenses: [] } as VpProjectData,
  surfaces: [surface('s-show', 'Show video')],
  models: [
    model('wallL', 'Wall L'), model('wallR', 'Wall R'), model('forest', 'Forest'),
    model('bystander', 'Bystander', { surfaceId: 's-show', uvMode: 'projected', uvProjFrom: 'proj-1' }),
  ],
};
const untouched = clone({ s: base.surfaces[0], m: base.models[3], c: base.vp.cameras[1] });

console.log('1. a new Stage compiles into the primitives');
let st = newStage(base.vp, 'stA', 'Stage A');
check(st.camera === 'cam1', 'a new Stage picks the first tracked camera', st.camera);
st = { ...st, screens: ['wallL', 'wallR'], world: { models: ['forest'], look: 'full' } };
let plan = editStage(null, st, base, newId);
let doc = apply(base, plan);
let s = stageOf(doc, 'stA');
const inner = doc.surfaces.find((x) => x.id === s.managed.innerSurface);
const outer = doc.surfaces.find((x) => x.id === s.managed.outerSurface);
const eye = doc.vp.cameras.find((c) => c.id === s.managed.eye);
check(!!inner && inner.content.type === 'VP_CAMERA' && inner.content.vpCameraId === 'cam1' && inner.content.look === 'full', 'the inner surface: a Virtual camera from cam1, Full look', JSON.stringify(inner?.content));
check(!!eye && eye.source.kind === 'fixed' && eye.fovDeg >= 90, 'the stage eye: a fixed camera, wide', JSON.stringify(eye?.source));
check(!!outer && outer.content.vpCameraId === s.managed.eye, 'the outer surface: a Virtual camera from the eye');
const wl = doc.models.find((m) => m.id === 'wallL')!;
check(wl.surfaceId === inner?.id && wl.uvMode === 'projected' && wl.uvProjFrom === 'vp:cam1' && wl.uvProjSoft === st.inner.feather, 'a screen: bound to the inner surface, projected from vp:cam1, feathered');
check(wl.uvProjUnder?.surfaceId === outer?.id && wl.uvProjUnder?.from === `vp:${s.managed.eye}`, 'a screen: outside view = the outer surface from the eye');
check(doc.models.find((m) => m.id === 'forest')!.vpWorld === true, 'the world model is marked vpWorld');
check(doc.vp.cameras.find((c) => c.id === 'cam1')!.overscan === st.inner.overscan, 'the camera carries the Stage\'s overscan');

console.log('2. idempotent');
plan = compileStage(s, doc, { apply: 'all', newId });
check(writes(plan) === 0 && plan.issues.length === 0, 'compiling the compiled document plans nothing', JSON.stringify(plan.issues));
check(ensureStages(doc, newId) === null, 'the plugin\'s own pass has nothing to do');

console.log('3. touches only what it names');
check(JSON.stringify(untouched) === JSON.stringify({ s: doc.surfaces.find((x) => x.id === 's-show'), m: doc.models.find((m) => m.id === 'bystander'), c: doc.vp.cameras.find((c) => c.id === 'other') }),
  'the show surface, the bystander model and the other camera are byte-identical');

console.log('4. hand edits are reported, not reverted; missing pieces are recreated');
const handEdited: StageDoc = { ...doc, models: doc.models.map((m) => (m.id === 'wallR' ? { ...m, uvProjSoft: 0.2 } : m)) };
const ens = ensureStages(handEdited, newId);
check(ens === null, 'the plugin\'s pass does not revert a hand-edited feather');
const drift = driftOf(compileStage(s, handEdited, { apply: 'all', newId }));
check(drift.length === 1 && drift[0].target.id === 'wallR' && /feather/.test(drift[0].what), 'the drift names it', drift.map((d) => d.what).join(' | '));
const recalled: StageDoc = { ...doc, surfaces: doc.surfaces.filter((x) => x.id !== s.managed.innerSurface) };   // a scene recall dropped it
const ens2 = ensureStages(recalled, newId);
const back = ens2 ? apply(recalled, ens2) : recalled;
check(!!ens2 && back.surfaces.some((x) => x.id === s.managed.innerSurface), 'a missing managed surface is recreated, under the same id');
check(ens2 !== null && Object.keys(ens2.models).length === 0, 'and nothing else is written by that pass');

console.log('5. Keep adopts the document');
const kept = adoptStage(s, handEdited);
check(kept.inner.feather === 0.2, `Keep takes the changed screen's feather (${kept.inner.feather})`);
const handEdited2: StageDoc = { ...doc, models: doc.models.map((m) => (m.id === 'wallR' ? { ...m, surfaceId: 's-show' } : m)) };
const kept2 = adoptStage(s, handEdited2);
check(!kept2.screens.includes('wallR') && kept2.screens.includes('wallL'), 'Keep drops a screen the operator re-purposed');
const d2: StageDoc = { ...handEdited2, vp: { ...handEdited2.vp, stages: [kept2] } };
check(driftOf(compileStage(kept2, d2, { apply: 'all', newId })).length === 0, 'after Keep there is no drift');

console.log('6. edit releases; delete removes only its own');
const s2 = { ...s, screens: ['wallL'], outer: { mode: 'none' as const } };
plan = editStage(s, s2, doc, newId);
const doc2 = apply(doc, plan);
const wr = doc2.models.find((m) => m.id === 'wallR')!;
check(!wr.uvProjFrom && !wr.surfaceId && !wr.uvProjUnder && wr.uvMode === undefined, 'an unticked screen is released', JSON.stringify(wr));
check(!doc2.surfaces.some((x) => x.id === s.managed.outerSurface) && !doc2.vp.cameras.some((c) => c.id === s.managed.eye), 'leaving the stage eye removes the eye and its surface');
check(!doc2.models.find((m) => m.id === 'wallL')!.uvProjUnder, 'the remaining screen has no outside view');
const s3 = stageOf(doc2, 'stA');
check(managedCount(s3, doc2) === 1, 'the Stage now manages 1 thing', String(managedCount(s3, doc2)));
const doc3 = apply(doc2, deleteStage(s3, doc2, true));
check(!(doc3.vp.stages ?? []).length && !doc3.surfaces.some((x) => x.id === s3.managed.innerSurface), 'delete + remove: the Stage and its surface are gone');
check(!doc3.models.find((m) => m.id === 'wallL')!.uvProjFrom, 'and its screen is released');
check(JSON.stringify(doc3.models.find((m) => m.id === 'bystander')) === JSON.stringify(untouched.m) && doc3.surfaces.some((x) => x.id === 's-show'), 'the bystander and the show surface survive everything');
const doc4 = apply(doc2, deleteStage(s3, doc2, false));
check(doc4.surfaces.some((x) => x.id === s3.managed.innerSurface) && doc4.models.find((m) => m.id === 'wallL')!.uvProjFrom === 'vp:cam1', 'delete + keep: the surface and the binding stay, unmanaged');

console.log('7. a hand-written project with a Stage only');
const bare: StageDoc = { ...base, vp: { ...base.vp, stages: [{ ...newStage(base.vp, 'stB', 'Stage B'), screens: ['wallL'], world: { models: ['forest'], look: 'simple' }, outer: { mode: 'none' } }] } };
const e = ensureStages(bare, newId);
check(!!e && e.upsertSurfaces.length === 1 && !!e.vp?.stages?.[0].managed.innerSurface, 'the plugin\'s pass creates the inner surface and records its id');
check(!!e && e.models.wallL?.uvProjFrom === 'vp:cam1' && e.models.forest?.vpWorld === true, 'a never-applied Stage gets its full first compile (screen bound, world marked)');
const applied = apply(bare, e!);
check(ensureStages(applied, newId) === null, 'after which the pass has nothing to do');
const later: StageDoc = { ...applied, models: applied.models.map((m) => (m.id === 'wallL' ? { ...m, uvProjSoft: 0.3 } : m)) };
check(ensureStages(later, newId) === null, 'and a later hand edit is left alone (the Stage now has a managed record)');

console.log('8. UX6: world presets and exposure');
{
  const b2: StageDoc = { ...base, models: [...base.models, model('desert', 'Desert')] };
  let st8: VpStage = { ...newStage(b2.vp, 'stC', 'Stage C'), screens: ['wallL'], world: { models: ['forest'], look: 'simple' }, outer: { mode: 'stageEye' },
    worlds: [{ id: 'wf', name: 'Forest', models: ['forest'] }, { id: 'wd', name: 'Desert', models: ['desert'] }] };
  let d8 = apply(b2, editStage(null, st8, b2, newId));
  st8 = stageOf(d8, 'stC');
  const mf = () => d8.models.find((m) => m.id === 'forest')!, md = () => d8.models.find((m) => m.id === 'desert')!;
  check(mf().vpWorld === true && mf().visible !== false && md().vpWorld === true && md().visible === false, 'the active world shown, the parked one marked AND hidden (never in the venue)');
  check(activeWorld(st8)?.id === 'wf', 'the active preset is Forest');
  const sw = { ...st8, world: { ...st8.world, models: ['desert'] } };
  d8 = apply(d8, editStage(st8, sw, d8, newId));
  check(md().visible === true && mf().visible === false && mf().vpWorld === true, 'switching to Desert: Desert shown, Forest parked (still the world, hidden)');
  check(driftOf(compileStage(stageOf(d8, 'stC'), d8, { apply: 'all', newId })).length === 0, 'no drift after a switch');
  const hidden: StageDoc = { ...d8, models: d8.models.map((m) => (m.id === 'desert' ? { ...m, visible: false } : m)) };
  check(ensureStages(hidden, newId) === null && driftOf(compileStage(stageOf(hidden, 'stC'), hidden, { apply: 'all', newId })).some((i) => /hidden/.test(i.what)), 'hiding the active world by hand is reported, not reverted');
  const ex = { ...stageOf(d8, 'stC'), inner: { ...stageOf(d8, 'stC').inner, exposure: -1.5 }, outer: { mode: 'stageEye' as const, exposure: 0.5 } };
  d8 = apply(d8, editStage(stageOf(d8, 'stC'), ex, d8, newId));
  const sc = stageOf(d8, 'stC');
  check(d8.surfaces.find((x) => x.id === sc.managed.innerSurface)?.content.vpExposure === -1.5 && d8.surfaces.find((x) => x.id === sc.managed.outerSurface)?.content.vpExposure === 0.5, 'inner / outer exposure reach the two managed surfaces as vpExposure');
  const ex0 = { ...sc, inner: { ...sc.inner, exposure: 0 } };
  d8 = apply(d8, editStage(sc, ex0, d8, newId));
  check(!('vpExposure' in (d8.surfaces.find((x) => x.id === sc.managed.innerSurface)?.content ?? {})), 'exposure back to 0 removes the key (an untouched surface saves as before)');
  const noPresets = { ...stageOf(d8, 'stC'), worlds: undefined, world: { ...stageOf(d8, 'stC').world, models: ['desert'] } };
  d8 = apply(d8, editStage(stageOf(d8, 'stC'), noPresets, d8, newId));
  check(mf().vpWorld === undefined && mf().visible === true, 'dropping the presets releases the parked world: unmarked and shown again');
}

console.log('9. K7: a green-screen Stage');
{
  // A wall Stage switched to a green screen: the screens are released (never projected), the eye + outside view go,
  // a Camera feed and a Key are made — the feed keyed over the inner surface, the Stage's camera and screens.
  let st9: VpStage = { ...newStage(base.vp, 'stG', 'Green'), screens: ['wallL'], world: { models: ['forest'], look: 'simple' } };
  let d9 = apply(base, editStage(null, st9, base, newId));
  st9 = stageOf(d9, 'stG');
  check(d9.models.find((m) => m.id === 'wallL')?.uvProjFrom === 'vp:cam1' && !!st9.managed.eye, 'as a wall first: wallL projected, an eye made');
  const g = { ...st9, kind: 'greenscreen' as const };
  d9 = apply(d9, editStage(st9, g, d9, newId));
  const sg = stageOf(d9, 'stG');
  const wl9 = d9.models.find((m) => m.id === 'wallL')!;
  check(!wl9.uvProjFrom && !wl9.surfaceId && !wl9.uvMode, 'green: wallL is no longer projected onto (it is the physical green)', JSON.stringify({ f: wl9.uvProjFrom, s: wl9.surfaceId, m: wl9.uvMode }));
  check(!sg.managed.eye && !sg.managed.outerSurface && !d9.vp.cameras.some((c) => c.id === st9.managed.eye) && !d9.surfaces.some((x) => x.id === st9.managed.outerSurface), 'green: the eye and the outside view are removed');
  const feed = d9.surfaces.find((x) => x.id === sg.managed.feedSurface), key = d9.surfaces.find((x) => x.id === sg.managed.keySurface);
  const k = key?.content.key as { plate?: string; background?: string; camera?: string; screenIds?: string[]; uid?: string } | undefined;
  check(feed?.content.type === 'VP_SDI', 'green: a Camera feed surface is made', JSON.stringify(feed?.content));
  check(key?.content.type === 'VP_KEY' && k?.plate === feed?.id && k?.background === sg.managed.innerSurface && k?.camera === 'cam1' && JSON.stringify(k?.screenIds) === '["wallL"]' && !!k?.uid,
    'green: the Key keys the feed over the camera view, with the Stage camera + screens', JSON.stringify(k));
  check(writes(compileStage(sg, d9, { apply: 'all', newId })) === 0, 'green: compiling the compiled document plans nothing (idempotent)');
  // The operator's own key settings are never touched; a re-pointed plate is drift, reverted only by Re-apply.
  const tuned: StageDoc = { ...d9, surfaces: d9.surfaces.map((x) => (x.id === key!.id ? { ...x, content: { ...x.content, key: { ...k, strength: 0.8, assist: true, wrap: 0.3 } } } : x)) };
  check(writes(compileStage(sg, tuned, { apply: 'all', newId })) === 0, 'green: the operator’s strength / AI / wrap are theirs — no drift');
  const repointed: StageDoc = { ...tuned, surfaces: tuned.surfaces.map((x) => (x.id === key!.id ? { ...x, content: { ...x.content, key: { ...(x.content.key as object), plate: 's-show' } } } : x)) };
  check(ensureStages(repointed, newId) === null && driftOf(compileStage(sg, repointed, { apply: 'all', newId })).length === 1, 'green: a re-pointed plate is reported, not reverted by the plugin');
  const re = apply(repointed, compileStage(sg, repointed, { apply: 'all', newId }));
  const rk = re.surfaces.find((x) => x.id === key!.id)?.content.key as Record<string, unknown>;
  check(rk.plate === feed?.id && rk.strength === 0.8 && rk.assist === true, 'green: Re-apply puts the plate back and keeps the operator’s settings', JSON.stringify(rk));
  // A screen added to the Stage reaches the Key.
  const more = { ...sg, screens: ['wallL', 'wallR'] };
  const dm = apply(re, editStage(sg, more, re, newId));
  check(JSON.stringify((dm.surfaces.find((x) => x.id === key!.id)?.content.key as { screenIds?: string[] }).screenIds) === '["wallL","wallR"]', 'green: a screen added to the Stage reaches the Key');
  // A missing key (a scene recall dropped it) is recreated by the plugin's own pass.
  const dropped: StageDoc = { ...dm, surfaces: dm.surfaces.filter((x) => x.id !== key!.id) };
  const ens9 = ensureStages(dropped, newId);
  check(!!ens9 && ens9.upsertSurfaces.some((x) => x.id === key!.id), 'green: a missing Key is recreated');
  // Back to a wall: feed and key go, the screens are projected again, an eye is made.
  const sm = stageOf(dm, 'stG');
  const dw = apply(dm, editStage(sm, { ...sm, kind: undefined }, dm, newId));
  const sw9 = stageOf(dw, 'stG');
  check(!dw.surfaces.some((x) => x.id === sm.managed.feedSurface || x.id === sm.managed.keySurface) && !sw9.managed.feedSurface && !sw9.managed.keySurface, 'back to a wall: the feed and the key are removed');
  check(dw.models.find((m) => m.id === 'wallL')?.uvProjFrom === 'vp:cam1' && !!sw9.managed.eye, 'back to a wall: the screens are projected again, an eye made');
  // Deleting a green Stage with its pieces removes feed + key too; Keep keeps a green Stage's screens.
  const del = apply(dm, deleteStage(sm, dm, true));
  check(!del.surfaces.some((x) => x.id === sm.managed.feedSurface || x.id === sm.managed.keySurface || x.id === sm.managed.innerSurface), 'deleting it removes feed, key and camera view');
  check(managedCount(sm, dm) === 3, 'it counts 3 things it made (camera view, feed, key)', String(managedCount(sm, dm)));
  check(JSON.stringify(adoptStage(sm, dm).screens) === '["wallL","wallR"]', 'Keep keeps a green Stage’s (unprojected) screens');
  check(JSON.stringify(clone({ s: dm.surfaces.find((x) => x.id === 's-show'), m: dm.models.find((m) => m.id === 'bystander'), c: dm.vp.cameras.find((c) => c.id === 'other') })) === JSON.stringify(untouched), 'and nothing else was touched');
}

console.log('10. K7-3: SDI program out');
{
  const wall: VpStage = { ...newStage(base.vp, 'stW', 'Wall'), managed: { innerSurface: 'stW-inner' } };
  const green: VpStage = { ...newStage(base.vp, 'stK', 'Green'), kind: 'greenscreen', managed: { innerSurface: 'stK-inner', keySurface: 'stK-key' } };
  check(sdiOuts([wall, green]).length === 0, 'no programOut: nothing played out');
  const o = sdiOuts([{ ...wall, programOut: {} }, { ...green, programOut: { device: 'DeckLink 8K Pro (1)', mode: '1080p50', keyFill: true } }]);
  check(JSON.stringify(o) === JSON.stringify([
    { id: 'sdi-stW', surface: 'stW-inner', device: '', mode: 'auto', keyFill: false },
    { id: 'sdi-stK', surface: 'stK-key', device: 'DeckLink 8K Pro (1)', mode: '1080p50', keyFill: true },
  ]), 'a wall plays its camera view; a green screen its KEY (key & fill only there), device and mode as set', JSON.stringify(o));
  check(sdiOuts([{ ...wall, programOut: { keyFill: true } }])[0].keyFill === false, 'a wall never keys & fills (it has no key)');
  check(sdiOuts([{ ...green, managed: { innerSurface: 'x' }, programOut: {} }]).length === 0, 'a green Stage whose key is not made yet asks for nothing');
  const msg = JSON.parse(engineMessage({ ...base.vp, stages: [{ ...green, programOut: {} }] } as VpProjectData));
  check(Array.isArray(msg.sdiOuts) && msg.sdiOuts[0].surface === 'stK-key' && Array.isArray(msg.cameras), 'the VP message carries them beside the cameras', JSON.stringify(msg.sdiOuts));
  check(!('sdiOuts' in JSON.parse(engineMessage(base.vp))), 'and says nothing of them when there are none (an old project’s message unchanged)');
  const n = normalizeStage({ ...green, programOut: { device: '', mode: 'nonsense-but-kept', keyFill: 'yes' as unknown as boolean } }, 0);
  check(JSON.stringify(n.programOut) === '{"mode":"nonsense-but-kept"}', 'a stored programOut is read defensively (keyFill only when true; an empty device dropped)', JSON.stringify(n.programOut));
}

console.log(fails ? `\n${fails} FAILED` : '\nall ok');
process.exit(fails ? 1 : 0);
