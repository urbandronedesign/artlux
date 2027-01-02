// The assistant of ArtLux Show, without the app: its five tools on the example projects, with faults put in on purpose, and its door
// over real HTTP with a false window. `npm run test:assistant`. The shared door has tests of its own (npm run ix assistant-door).
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict');
const ROOT = path.join(__dirname, '..'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'artlux-assistant-'));
const r = (p) => path.join(ROOT, p).replaceAll('\\', '/');
require('esbuild').buildSync({
  stdin: { contents: `export { createShowTools } from '${r('src/renderer/assistant/showTools.ts')}'; export { explainZoneTrigger } from '${r('plugins/lidar-tracking/src/zoneWords.ts')}';
    export { scrub } from '${r('plugins/assistant/src/scrub.ts')}'; export { createKeeper } from '${r('plugins/assistant/src/keeper.ts')}'; export { INSTRUCTIONS, INSTRUCTIONS_CALIBRATOR } from '${r('plugins/assistant/src/words.ts')}';
    export { answer } from '${r('plugins/assistant/src/plugin.renderer.ts')}'; export { calibrationAnswer } from '${r('plugins/calibration/src/assistantTool.ts')}'; export { proposing } from '${r('plugins/assistant/src/words.ts')}'; export { runEdits, makeProposal, deskMark } from '${r('src/renderer/assistant/proposals.ts')}'; export * as rigEdit from '${r('src/renderer/services/projectorRig.ts')}'; export { fitPictures } from '${r('src/renderer/services/pictureFit.ts')}'; export { searchProjectors } from '${r('src/renderer/services/projectorSearch.ts')}'; export { SHIPPED_PROJECTORS } from '${r('packages/projection/src/models.ts')}'; export { screenRay, reportRig } from '${r('packages/projection/src/plan.ts')}'; export { calibMark, referenceIsOld } from '${r('plugins/calibration/src/checkHistory.ts')}'; export { HELP_REGISTRY } from '${r('src/renderer/help/registry.ts')}';`, resolveDir: ROOT, loader: 'ts' },
  bundle: true, platform: 'node', format: 'cjs', outfile: path.join(tmp, 'a.cjs'), logLevel: 'warning', alias: { '@artlux/assistant-door': r('packages/assistant-door/src/index.ts') },
});
const { createShowTools, explainZoneTrigger, scrub, createKeeper, INSTRUCTIONS, INSTRUCTIONS_CALIBRATOR, calibrationAnswer, calibMark, referenceIsOld, proposing, runEdits, makeProposal, deskMark, rigEdit, fitPictures, searchProjectors, SHIPPED_PROJECTORS, screenRay, reportRig, answer, HELP_REGISTRY } = require(path.join(tmp, 'a.cjs'));

const open = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'examples', f), 'utf8'));
const LIB = path.join(ROOT, 'resources/fixture-library'), cache = new Map();
const profile = (id) => { const f = id.split('/')[0]; if (!cache.has(f)) { const j = JSON.parse(fs.readFileSync(path.join(LIB, `${f}.json`), 'utf8')); cache.set(f, Array.isArray(j) ? j : j.profiles ?? Object.values(j)); } return cache.get(f).find((x) => x?.id === id); };
function desk(p, o = {}) {
  const tools = createShowTools({ calibrator: o.calibrator, desk: o.desk,
    project: () => p, profiles: () => new Map((p.fixtures ?? []).filter((f) => f?.profileId).map((f) => [f.profileId, profile(f.profileId)]).filter(([, x]) => x)),
    defaults: () => ({ protocol: 'artnet', ip: '127.0.0.1', broadcast: false }), explain: (t) => (t.source === 'lidar.zone' ? explainZoneTrigger(t.params ?? {}, p.scene3D?.trackingZones ?? []) : undefined),
    exists: async (l) => l.map((x) => !(o.gone ?? []).some((g) => x.endsWith(g))), library: async () => [{ id: 'martin/mac-250-beam', manufacturer: 'Martin', model: 'MAC 250 Beam', modes: [{ key: '16bt', name: '16-bit', footprint: 13 }] }],
    manual: async () => [{ id: 'a', docId: 'a', doc: 'State machine', heading: 'The state that ends and waits', section: '', text: 'Tick Only after the state has finished in the transition inspector: it waits for the film.' }, { id: 'b', docId: 'b', doc: 'Build', heading: 'film code', section: '', text: 'film transition waits finished', audience: 'contributor' }],
    help: () => Object.values(HELP_REGISTRY),
    now: () => ({ playing: false, held: false, booting: false, playhead: 0, duration: 20, showTime: 0, stateId: null, stateSec: 0, sceneId: null, fps: 60, frameP99: 17, longFrames: 0, ...o.now }),
  });
  const all = { all: () => tools, register() {} };
  return { tools, all, async call(name, args = {}) { const a = await answer(all, { id: 1, do: 'call', name, args }); return a.text; }, raw: (name, args) => answer(all, { id: 1, do: 'call', name, args }) };
}
const tests = [];
const test = (n, f) => tests.push([n, f]);

test('the list stays small: 8 tools and about 3,500 tokens, with the instructions', () => {
  const { tools } = desk(open('interactive-show/interactive-show.artlux'));
  assert.ok(tools.length <= 8); assert.ok(JSON.stringify(tools).length + INSTRUCTIONS.length < 3500 * 3.5, String(JSON.stringify(tools).length + INSTRUCTIONS.length));
});
test('a zone that does not exist, two projectors off, and the ways between states', async () => {
  const p = open('interactive-show/interactive-show.artlux'); p.stateMachine.transitions.find((t) => t.id === 'tr_right').trigger.params.zoneId = 'zn_door';
  const d = desk(p), c = await d.call('check'), s = await d.call('look', { what: 'states' });
  assert.match(c, /Faults: 1\n.*"Welcome" -> "Story B" waits for something that does not exist/); assert.match(c, /Perhaps meant so: 2/);
  assert.match(s, /"Attract" -> "Welcome": when somebody enters zone "Entrance"; fade 1 s/); assert.match(s, /from ANY state -> "Attract": when nobody has been for 6 s in zone "Entrance" AND/); assert.match(s, /There are no others/);
  assert.match(await d.call('look', { what: 'Story A' }), /file story-a\.mp4/); assert.match(await d.call('look', { what: 'fixtures' }), /1 LED strip with 120 LEDs[^]*channels 1-480 \(480 channels\)/); assert.match(await d.call('look', { what: 'schedule' }), /no schedule/);
});
test('two lights on the same channels, with the footprint of the library', async () => {
  const p = open('lighting/02-a-recorded-busk.artlux'), clean = await desk(p).call('check'); assert.match(clean, /No fault found/);
  p.fixtures.find((f) => f.id === 'fx_mover_3').startAddress = 20; const d = desk(p), c = await d.call('check');
  assert.match(c, /"Mover 2" \(universe 0, channels 14-26[^]*"Mover 3" \(universe 0, channels 20-32/); assert.match(await d.call('look', { what: 'Wash 1' }), /levels now:.*red 100%/); assert.match(await d.call('look', { what: 'timeline' }), /moves only pan and tilt, on the group "Movers"/);
});
test('a state with no way out; ways that can never happen', async () => {
  const p = open('state-machine/03-interactive-installation.artlux'); p.stateMachine.transitions = p.stateMachine.transitions.filter((t) => t.id !== 'ember_return');
  assert.match(await desk(p).call('check'), /The state "Ember" has no way out/);
  const w = p.stateMachine.transitions.find((t) => t.id === 'tide_return'), tl = { duration: 10, loop: true, layers: [], clips: [] }; p.scenes.find((s) => s.id === 'sc_tide').timeline = tl;
  w.trigger = { kind: 'onTimelineEnd' }; assert.match(await desk(p).call('check'), /"Tide" -> "Attract" waits for the end of a timeline that loops/); tl.loop = false; assert.doesNotMatch(await desk(p).call('check'), /"Tide" ->/);
  w.trigger = { kind: 'afterDelay', seconds: 1 }; w.requireEnd = true; assert.match(await desk(p).call('check'), /does not hold at its end/); tl.holdAtEnd = true; assert.doesNotMatch(await desk(p).call('check'), /"Tide" ->/);
  tl.loop = true; w.trigger = { kind: 'manual' }; assert.doesNotMatch(await desk(p).call('check'), /"Tide" ->/, 'by hand it works');
});
test('a missing file is named, without its folder', async () => {
  const p = open('interactive-show/interactive-show.artlux'), c = await desk(p, { gone: ['story-a.mp4'] }).call('check'); assert.match(c, /1 file is missing on this PC: story-a\.mp4/); assert.doesNotMatch(c, /assets/);
});
test('a large project: counts above the list, and the rest on the next page', async () => {
  const p = { ...open('state-machine/03-interactive-installation.artlux'), surfaces: ['Ceiling', 'North', 'South'].map((name, i) => ({ id: `s${i}`, name, content: { type: 'EFFECT', effectId: 1 } })), fixtures: Array.from({ length: 180 }, (_, i) => ({ id: `f${i}`, name: `Arch ${i + 1}`, universe: i, startAddress: 1, ledCount: 170, channelsPerPixel: 3, surfaceId: `s${i % 3}` })) };
  const d = desk(p), a = await d.call('look', { what: 'fixtures' }); assert.match(a, /fixtures: 180 in all\.[^]*"Ceiling" 60/); assert.ok(a.length < 12_000);
  const next = JSON.parse(/The next: (\{.*?\})/.exec(a)[1]); assert.match(await d.call('look', next), new RegExp(`"Arch ${next.from}"`)); let seen = 0, at = { what: 'fixtures' };
  while (at) { const t = await d.call('look', at); seen += (t.match(/^- "Arch/gm) ?? []).length; const m = /The next: (\{.*?\})/.exec(t); at = m && JSON.parse(m[1]); } assert.equal(seen, 180, 'each one once');
});
test('find: the manual for who runs a show, the controls, the library; a name that is not there says what is near', async () => {
  const d = desk(open('interactive-show/interactive-show.artlux')); const m = await d.call('find', { words: 'transition wait until film finished' }); assert.match(m, /Only after the state has finished/); assert.doesNotMatch(m, /film code/);
  assert.match(await d.call('find', { words: 'mac 250 beam' }), /16-bit, 13 channels/); assert.match(await d.call('find', { words: 'blade clip' }), /Control "/);
  const no = await d.raw('look', { what: 'Story' }); assert.equal(no.isError, true); assert.match(no.text, /Near it: "Story A", "Story B"/); assert.equal((await d.raw('find', {})).isError, true);
});
test('projectors placed in the scene: what they light, and the faults a person would find on the ladder', async () => {
  const p = open('immersive-room/immersive-room.artlux'), d = desk(p), l = await d.call('look', { what: 'projectors' }), c = await d.call('check');
  assert.match(l, /rig: 14 in all[^]*EB-PU2010B with ELPLU04 14/); assert.match(l, /screen "Floor", 10 m x 10 m: 100% of it gets light, 379 to 379 lux on white, pixels of 3\.4 to 3\.4 mm, no distortion/); assert.match(c, /No fault found|^Perhaps/); assert.doesNotMatch(c, /Faults:/); assert.match(c, /14 of 14 projector outputs are switched OFF/);
  assert.match(await d.call('look', { what: 'East 1' }), /placed projector "East 1"[^]*lights "East wall"/);
  const at = (n) => p.projectorRig.projectors.find((x) => x.name === n), was = JSON.stringify(p), fresh = (f) => { Object.assign(p, JSON.parse(was)); f(); return desk(p).call('check'); };
  assert.match(await fresh(() => { at('North 2').visible = false; }), /% of the screen "North wall" gets no light/);
  assert.match(await fresh(() => { Object.assign(at('Floor 2-1').position, at('West 1').position); }), /"West 1" and "Floor 2-1" stand in each other/);
  assert.match(await fresh(() => { at('Floor 2-1').position = { x: -4, y: 3, z: 1.8 }; }), /The body of "Floor 2-1" stands in the light of "West 1"/);
  assert.match(await fresh(() => { const e = at('North 1'); e.shift = [0, 0]; e.rotation.x = -27; }), /looks at "North wall" at a slant/);
});
test('design: a room, a wall, and what is not possible', async () => {
  const d = desk(open('two-projectors/two-projectors.artlux')), r = await d.call('design', { width: 10, depth: 10, height: 4 });
  assert.match(r, /- 14 x Epson EB-PU2010B[^]*"Floor 3-2" at[^]*every surface is lit/); assert.doesNotMatch(r, /FAULTS|NaN|undefined/);
  assert.match(await d.call('design', { width: 6, height: 3.5, distance: 9 }), /- 1 x /); assert.match(await d.call('design', { width: 30, height: 15, lux: 5000, pixel: 1 }), /No projector in the library does this/);
  assert.equal((await d.raw('design', { width: 'wide' })).isError, true); assert.match(await d.call('find', { words: 'DU7299Z lens' }), /In the projector library: Vivitek DU7299Z \(9600 lumens, 1920 x 1200/);
});
// ── ArtLux Calibrator ──
const rigOf = () => {
  const cal = (at, rms) => ({ intrinsics: [], distortion: [], rotation: [], translation: [], imageSize: [1920, 1200], poseRms: rms, calibratedAt: at, intrinsicsSource: 'manual', posePicks: [1, 2, 3, 4, 5, 6] });
  const out = (id, name, displayId, c) => ({ surfaceId: id, name, enabled: true, displayId, useCalibration: true, calibration: c, blend: { w: 1, h: 1, alpha: [1], solvedAt: '2027-01-02T10:00:00Z', rigIds: ['a', 'b'] } });
  const outputs = [out('a', 'Left', 11, cal('2027-01-02T09:00:00Z', 0.8)), out('b', 'Right', 12, cal('2027-01-02T09:30:00Z', 1.1))];
  return { outputs, surfaces: [], displays: [{ id: 1, label: 'Desk' }, { id: 11, label: 'P1' }, { id: 12, label: 'P2' }], markers: 0, open: null, log: [], now: new Date('2027-01-05T12:00:00Z'), machine: [{ label: 'Displays', ok: true, detail: '3' }],
    rig: { signOff: { by: 'Somebody', at: '2027-01-02T11:00:00Z', checks: [], rig: outputs.map((o) => ({ surfaceId: o.surfaceId, calibratedAt: o.calibration.calibratedAt, blendSolvedAt: o.blend.solvedAt })) } } };
};
test('the Calibrator: a good rig has no fault, and three faults put in on purpose are found', () => {
  const good = calibrationAnswer(rigOf()); assert.match(good, /No fault found in the calibration/); assert.match(good, /2 switched on, 2 of these calibrated, 0 not/); assert.match(good, /The next thing to do: nothing/); assert.doesNotMatch(good, /undefined|NaN|Somebody/);
  const f = rigOf(); f.outputs[0].calibration.poseRms = 7.4; f.outputs[1].calibration.calibratedAt = '2027-01-03T09:00:00Z'; f.displays.pop();
  const a = calibrationAnswer(f); assert.match(a, /"Left" has a large error: 7\.4 pixels/); assert.match(a, /The blend of "Left", "Right" is old/); assert.match(a, /The display of "Right" is not connected/); assert.match(a, /signed off on 2027-01-02, and was changed after that/); assert.match(a, /The next thing to do: solve the blend/);
  const e = rigOf(); for (const o of e.outputs) o.blend = null; assert.match(calibrationAnswer(e), /No blend is solved/); e.outputs[0].softEdge = { left: 0, right: 0.2, top: 0, bottom: 0, gamma: 2.2 }; assert.doesNotMatch(calibrationAnswer(e), /No blend is solved/); assert.match(calibrationAnswer(e), /"Left".*no solved blend, soft edge set by hand: right 20% of its picture/);
  const t = rigOf(); t.outputs[1].displayId = 11; t.outputs[0].calibration = { ...t.outputs[0].calibration, poseRms: undefined, poseSeeded: 'North 1' };
  const b = calibrationAnswer(t); assert.match(b, /"Left" and "Right" are on the same display/); assert.match(b, /"Left": switched on.*only has a starting position/); assert.match(b, /The next thing to do: calibrate "Left"/);
  assert.match(calibrationAnswer({ ...rigOf(), outputs: [], rig: undefined }), /0 projector outputs[^]*Nothing is calibrated yet/);
});
test('two pictures on one wall: the overlap and its soft edge are told, and a missing one is found', async () => {
  const p = open('two-projectors/two-projectors.artlux'), d = desk(p, { calibrator: true }); assert.match(await d.call('look', { what: 'rig' }), /on "Wall" these pictures overlap: "Left" and "Right" \(\d+% of the screen\)\. Soft edge, as a share of each picture: "Left" right 33%; "Right" left 33%/);
  assert.match(await d.call('look', { what: 'outputs' }), /"Left" shows.*soft edge, as a share of its picture: right 33%/); assert.doesNotMatch(await d.call('check'), /without a soft edge/);
  for (const o of p.projectorOutputs) o.softEdge = undefined; assert.match(await desk(p).call('check'), /"Left" and "Right" overlap on "Wall" without a soft edge/); assert.match(await desk(p).call('look', { what: 'outputs' }), /no soft edge/);
});
test('moved or not: only the last check of THIS calibration tells, with its day', () => {
  const r = rigOf(); r.outputs[0].calibration.intrinsics = [2000, 0, 960, 0, 2000, 540, 0, 0, 1]; r.outputs[1].calibration.intrinsics = [1900, 0, 960, 0, 1900, 540, 0, 0, 1];
  const mark = (i) => calibMark(r.outputs[i].calibration), line = (i, day, outcome, driftMm, o = {}) => ({ ts: `2027-01-${day}T10:00:00Z`, event: 'surface', surfaceId: 'ab'[i], calibration: mark(i), oldReference: false, outcome, detail: 'd', driftMm, matched: 150, expected: 160, ...o });
  const say = (log, rig = {}) => calibrationAnswer({ ...r, rig: { ...r.rig, ...rig }, log }), left = (t) => /^- "Left": .*$/m.exec(t)[0];
  const never = say([]); assert.match(left(never), /never checked since this calibration$/); assert.match(never, /every calibrated projector: NOT possible, missing: a saved camera; registered markers; a stored scan/); assert.match(never, /Today is 2027-01-05/);
  const good = say([line(0, '03', 'gross-fault', 40), line(0, '04', 'ok', 1.24)]); assert.match(left(good), /2027-01-04 at \d\d:00 \(yesterday\): in place, within 1\.2 mm/); assert.match(good, /No fault found/);
  const moved = say([line(0, '04', 'ok', 1), line(0, '05', 'kept-old', 8.2)]); assert.match(left(moved), /\(today\): MOVED by about 8\.2 mm/); assert.match(moved, /"Left" had moved at the last check/); assert.match(moved, /next thing to do: look why "Left" has moved/);
  assert.match(left(say([line(0, '04', 'gross-fault', 9, { matched: 20 })])), /NOT CLEAR, 20 of 160 dots seen/); assert.match(left(say([line(0, '04', 'gross-fault', null, { matched: 0 })])), /NOT CLEAR, 0 of 160/);
  assert.match(left(say([line(0, '03', 'ok', 2), line(0, '05', 'aborted', null, { detail: 'camera would not open' })])), /in place, within 2\.0 mm; the last try, on 2027-01-05 .*measured nothing: camera would not open/);
  // Another calibration, another project with the same screen, and a line from before the mark: none of them is proof.
  for (const o of [{ calibration: 'ffffffff' }, { calibration: undefined }]) assert.match(left(say([line(0, '04', 'ok', 1, o)])), /never checked since this calibration \(the log of this PC/);
  r.outputs[0].enabled = false; const off = say([line(0, '04', 'ok', 1)]); assert.match(left(off), /in place, within 1\.0 mm/, 'an output that is off keeps its history'); assert.match(off, /"Left": NOT possible, missing: the output is switched off/); r.outputs[0].enabled = true;
  const old = say([line(0, '04', 'kept-old', 30, { oldReference: true })]); assert.match(left(old), /OLDER calibration, so it proves nothing/); assert.doesNotMatch(old, /had moved/);
});
test('a stored scan of an older calibration is not trusted', () => {
  const c = { intrinsics: [1], rotation: [1], translation: [1], calibratedAt: '2027-01-02T10:00:00.000Z' }, ref = (o) => ({ surfaceId: 'a', capturedAt: '2027-01-02T10:00:00.020Z', probes: { proj: [], world: [] }, baseline: {}, ...o });
  assert.equal(referenceIsOld(ref(), c), false); assert.equal(referenceIsOld(ref({ capturedAt: '2026-12-01T10:00:00Z' }), c), true);
  assert.equal(referenceIsOld(ref({ calibration: calibMark(c) }), { ...c, calibratedAt: '2027-01-03T10:00:00Z' }), false); assert.equal(referenceIsOld(ref({ calibration: 'ffffffff' }), c), true);
});
test('the Calibrator reads the same file without the parts that only Show has', async () => {
  const d = desk(open('interactive-show/interactive-show.artlux'), { calibrator: true }), l = await d.call('look'), c = await d.call('check');
  assert.deepEqual(d.tools.map((t) => t.name), ['look', 'check', 'find', 'design']); assert.ok(JSON.stringify(d.tools).length + INSTRUCTIONS_CALIBRATOR.length + 600 < 3500 * 3.5);
  assert.match(l, /open in ArtLux Calibrator/); assert.doesNotMatch(l, /^(states|scenes|fixtures|cues):/m); assert.doesNotMatch(c, /The (state|way) /); assert.match(c, /call the tool calibration/);
  assert.match(await d.call('look', { what: 'states' }), /Open the project in ArtLux Show/); assert.match(INSTRUCTIONS_CALIBRATOR, /^These tools read the project that is open in ArtLux Calibrator[^]*call calibration for alignment/);
  assert.match(await desk(open('immersive-room/immersive-room.artlux'), { calibrator: true }).call('look', { what: 'projectors' }), /rig: 14 in all/);
});
// ── proposals ──
const input = (p, o = {}) => { let n = 0; return { models: p.scene3D?.models ?? [], rig: p.projectorRig ?? { projectors: [], models: [] }, outputs: p.projectorOutputs ?? [], mine: [], ray: null, id: () => `new${++n}`, ...o }; };
const wall = () => input(open('two-projectors/two-projectors.artlux')), empty = () => input({});
test('an edit by proposal is the same as by hand, and the project it was made for stays as it was', () => {
  const d = wall(), was = JSON.stringify([d.models, d.rig]), p = d.rig.projectors[0], ray = screenRay(d.models);
  const out = runEdits(d, [{ do: 'change_projector', name: 'left', z: 9, shiftUp: -40 }]); assert.deepEqual(out.rig, rigEdit.patchProjector(d.rig, p.id, { position: { ...p.position, z: 9 }, shift: [0, -0.4] }, ray)); assert.equal(out.rig.projectors[0].throwDist, 9);
  assert.deepEqual(runEdits(d, [{ do: 'remove_projector', name: 'Left' }]).rig, rigEdit.removeProjector(d.rig, p.id)); assert.deepEqual(runEdits(d, [{ do: 'light', reflect: 50, ambient: 5 }]).rig, rigEdit.patchLight(d.rig, { reflectance: 0.5, ambient: 5 }));
  assert.equal(JSON.stringify([d.models, d.rig]), was);
});
test('a projector put in front of a screen: square, its picture on the middle, and the lens that can do it', () => {
  const d = wall(), out = runEdits(d, [{ do: 'remove_projector', name: 'Left' }, { do: 'remove_projector', name: 'Right' }, { do: 'add_projector', name: 'One', model: 'Panasonic PT-RZ14K', screen: 'wall', distance: 8, pictureWidth: 5, y: 3.9, hung: true }]);
  const p = out.rig.projectors[0]; assert.deepEqual([p.position, p.mount, p.throwDist], [{ x: 0, y: 3.9, z: 8 }, 'ceiling', 8]); const m = reportRig(out.models, out.rig).machines[0]; assert.ok(Math.abs(m.picture[0] - 5) < 0.01, String(m.picture)); assert.ok(Math.abs(p.position.y + p.shift[1] * m.picture[1] - 2.1) < 0.01, 'the middle of the picture is the middle of the wall');
  const far = runEdits(d, [{ do: 'change_projector', name: 'Left', shiftUp: 200 }]); assert.match(far.lines[0], /BUT its lens shifts no further/); assert.match(runEdits(d, [{ do: 'change_projector', name: 'Left', pictureWidth: 90 }]).lines[0], /BUT its lens cannot make a picture 90 m wide/);
});
test('a screen filled, and a whole room, as one proposal without a fault', () => {
  const s = makeProposal(empty(), [{ do: 'add_screen', name: 'Long', width: 12, height: 4 }, { do: 'fill_screen', screen: 'Long' }], () => []); assert.ok(s.rig.projectors.length >= 2); const a = reportRig(s.models, s.rig).screens[0]; assert.equal(a.covered, 1); assert.ok(a.stretch < 1.01 && a.lux.min > 250, JSON.stringify(a)); assert.match(s.rows[0].before, /not there/); assert.match(s.rows[0].after, /100% lit/);
  const turned = runEdits(empty(), [{ do: 'add_screen', name: 'Side', width: 6, height: 3, x: 5, turn: -90 }, { do: 'fill_screen', screen: 'Side', model: 'PT-RZ14K' }]); assert.equal(reportRig(turned.models, turned.rig).screens[0].covered, 1);
  const r = makeProposal(empty(), [{ do: 'room', width: 10, depth: 10, height: 4 }], () => []); assert.equal(r.rig.projectors.length, 14); assert.equal(r.models.length, 5); assert.ok(reportRig(r.models, r.rig).screens.every((x) => x.covered === 1)); assert.equal(r.lines.length, 1); assert.ok(r.rows.every((x) => / 379 lux/.test(x.after)), 'the light of the overlaps is not counted twice: ' + JSON.stringify(r.rows)); assert.ok(r.rig.projectors.every((p) => p.outputId === undefined));
  assert.throws(() => runEdits({ ...empty(), models: r.models, rig: r.rig }, [{ do: 'room', width: 10, depth: 10, height: 4 }]), /already/);
});
test('a fault that gets smaller is not called new, and one that grows is', () => {
  const f = (was, now) => { let n = 0; return makeProposal(wall(), [{ do: 'light', ambient: 3 }], () => (n++ ? now : was)).faults; };
  assert.deepEqual(f(['14.0% of the screen "Wall 2" gets no light.'], ['10.6% of the screen "Wall 2" gets no light.']), []); assert.equal(f(['14% of the screen "Wall 2" gets no light.'], ['15% of the screen "Wall 2" gets no light.']).length, 1); assert.equal(f(['14% of the screen "Wall 2" gets no light.'], ['9% of the screen "Wall 3" gets no light.']).length, 1);
});
test('what cannot be proposed says what to do instead', () => {
  const d = wall(), no = (e, m) => assert.throws(() => runEdits(d, e), m, JSON.stringify(e));
  no('x', /must be a list/); no([], /From 1 to 60/); no([{ do: 'set_output' }], /There is no edit "set_output".*add_projector/); no([{ do: 'change_projector', name: 'Middle' }], /There is no placed projector "Middle".*"Left", "Right"/); no([{ do: 'change_projector', name: 'Left', z: 'far' }], /z must be a number/);
  no([{ do: 'add_projector', model: 'XYZ 1' }], /no projector "XYZ 1"/); no([{ do: 'change_projector', name: 'Left', lens: 'L9' }], /has no lens "L9". It has: ET-/); no([{ do: 'add_projector', name: 'left' }], /taken/); assert.throws(() => makeProposal(d, [{ do: 'change_projector', name: 'Left', x: -2 }], () => []), /change nothing/);
  const b = { ...d, models: [{ ...d.models[0], surfaceId: 'srf_left' }] }; assert.throws(() => runEdits(b, [{ do: 'remove_screen', name: 'Wall' }]), /Only the person can remove it/);
});
test('propose: only what was read, shown and not done, and the answer comes with the next reading', async () => {
  const p = open('two-projectors/two-projectors.artlux'); let read = null, shown = null, last = null;
  const desk2 = { input: () => input(p), waiting: () => !!shown, show: (x) => { shown = x; }, takeLast: () => { const l = last; last = null; return l; }, setRead: (m) => { read = m; }, wasRead: () => read };
  const d = desk(p, { calibrator: true, desk: desk2 }), e = { edits: [{ do: 'change_projector', name: 'Left', x: -4 }] }; assert.deepEqual(d.tools.map((t) => t.name), ['look', 'check', 'find', 'design', 'propose']);
  assert.ok(JSON.stringify(d.tools).length + proposing(INSTRUCTIONS_CALIBRATOR).length + 600 < 3500 * 3.5, String(JSON.stringify(d.tools).length));
  assert.match(await d.call('propose', e), /Read the project first/); await d.call('look'); const a = await d.call('propose', e); assert.match(a, /NOTHING HAS CHANGED yet/); assert.match(a, /"Wall": .* -> /); assert.equal(p.projectorRig.projectors[0].position.x, -2); assert.equal(shown.rig.projectors[0].position.x, -4);
  p.projectorRig.projectors[1].position.x = 3; assert.match(await d.call('propose', e), /was changed since you read it/); last = 'The person REFUSED your last proposal.'; assert.match(await d.call('look', { what: 'rig' }), /^The person REFUSED/); assert.doesNotMatch(await d.call('look'), /REFUSED/);
  assert.ok(!desk(p).tools.some((t) => t.name === 'propose'), 'ArtLux Show places no projector');
});
test('the pictures follow the projectors: the example as it is, an empty rig, a film for several walls', () => {
  const near = (a, b) => Object.keys(b).every((k) => typeof b[k] !== 'number' || Math.abs(a[k] - b[k]) < 0.002); let n = 0; const id = () => `s${++n}`;
  for (const f of ['two-projectors/two-projectors.artlux', 'immersive-room/immersive-room-shader.artlux']) {
    const p = open(f), r = fitPictures({ surfaces: p.surfaces, outputs: p.projectorOutputs, rig: p.projectorRig, models: p.scene3D.models }, id); assert.deepEqual([r.made, r.fitted, r.alone], [0, p.projectorOutputs.length, []]);
    for (const s of p.surfaces) if (s.content.sliceRect) assert.ok(near(r.surfaces.find((x) => x.id === s.id).content.sliceRect, s.content.sliceRect), `${f} ${s.name}`); for (const o of p.projectorOutputs) assert.ok(near(r.outputs.find((x) => x.surfaceId === o.surfaceId).softEdge, o.softEdge), `${f} ${o.name}`);
  }
  const s = runEdits(empty(), [{ do: 'add_screen', name: 'Long', width: 12, height: 4 }, { do: 'fill_screen', screen: 'Long' }, { do: 'add_projector', name: 'Slant', model: 'PT-RZ14K', x: 3, y: 2, z: 9, turn: 30 }]), r = fitPictures({ surfaces: [], outputs: [], rig: s.rig, models: s.models }, id);
  assert.deepEqual(r.alone, ['Slant']); assert.equal(r.made, s.rig.projectors.length - 1); assert.ok(r.outputs.every((o) => o.enabled === false && o.displayId === null)); assert.equal(r.surfaces.length, r.made + 1); assert.ok(r.outputs[0].softEdge.right > 0.05 && r.outputs[0].softEdge.left === 0);
  for (const p of r.rig.projectors) assert.equal(!!p.outputId, p.name !== 'Slant');
});
test('the library is found by a few letters', () => {
  const f = (w, l) => searchProjectors(SHIPPED_PROJECTORS, w, l).map((m) => m.name); assert.deepEqual(f('rz14'), ['PT-RZ14K']); assert.ok(f('vivitek du 7299').includes('DU7299Z')); assert.ok(f('ELPLU04').includes('EB-PU2010B')); assert.equal(f('').length, SHIPPED_PROJECTORS.length); assert.ok(f('', 20000).length < 20); assert.deepEqual(f('zzz'), []);
});
test('now', async () => { const d = desk(open('interactive-show/interactive-show.artlux'), { now: { playing: true, stateId: 'st_welcome', stateSec: 4, sceneId: 'sc_welcome' } }); assert.match(await d.call('now'), /The show plays[^]*State "Welcome" since 4 s\. Ways out of it:\n {2}"Welcome" -> "Story A"/); });
test('every example project is read whole, without a word that must not leave', async () => {
  const files = fs.readdirSync(path.join(ROOT, 'examples'), { recursive: true }).map(String).filter((f) => f.endsWith('.artlux')); assert.ok(files.length > 10);
  for (const f of files) { const p = open(f), d = desk(p); for (const [n, a] of [['look'], ['check'], ['now'], ...['surfaces', 'fixtures', 'groups', 'controllers', 'scenes', 'states', 'cues', 'timeline', 'audio', 'outputs', 'zones', 'schedule', 'assets', 'models'].map((what) => ['look', { what }])]) {
    const t = await d.raw(n, a ?? {}); assert.equal(t.isError, false, `${f} ${n} ${a?.what}: ${t.text}`); assert.doesNotMatch(t.text, /undefined|NaN|\[object|\d+\.\d+\.\d+\.\d+/, `${f} ${n} ${a?.what}`); } const c = await d.call('check'); assert.doesNotMatch(c, /Faults/, `${f} ${c}`); }
});
test('a broken project does not break a tool', async () => { for (const p of [{}, { surfaces: null, fixtures: [null], scenes: {}, stateMachine: 'x', timeline: null }]) { const d = desk(p); for (const n of ['look', 'check', 'now']) assert.equal((await d.raw(n, {})).isError, false, n); } });
test('no address and no folder leaves, whoever wrote the tool', () => {
  for (const [a, b] of [['at 192.168.1.20:6454 now', 'at [address]:6454 now'], ['C:\\Users\\Somebody\\My Show\\a b.mp4', 'a b.mp4'], ['x "D:/shows/one/two.mov", y', 'x "two.mov", y'], ['\\\\nas\\films\\x.mp4', 'x.mp4'], ['/Users/somebody/x.mp4', 'x.mp4'], ['file:///C:/a/b.png', 'b.png'], ['https://example.org/a', 'https://example.org/a'], ['and/or 1/2', 'and/or 1/2']]) assert.equal(scrub(a), b);
  assert.match(scrub('line\n'.repeat(5000)), /CUT HERE/);
});

// ── the door ──
const keepers = [];
const META = { 'Content-Type': 'application/json' };
function app(o = {}) {
  const file = o.file ?? path.join(tmp, `k${keepers.length}.json`), d = desk(open('interactive-show/interactive-show.artlux')), told = [];
  const k = createKeeper({ file, port: o.port ?? 45871 + keepers.length, barred: o.barred ?? null, about: { info: { name: 'artlux-show', title: 'ArtLux Show', version: '1' }, instructions: INSTRUCTIONS }, patienceMs: 300, quietMs: o.quiet ?? 60_000, tell: (n) => told.push(n), ask: (q) => { if (!o.deaf) void answer(d.all, q).then((a) => k.answer(a)); } });
  keepers.push(k);
  return { k, file, told, ask: (method, params, key = k.text('key')) => fetch(k.text('address'), { method: 'POST', headers: { ...META, Authorization: `Bearer ${key}` }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) }).then(async (x) => ({ status: x.status, ...(await x.json()) })) };
}
test('off at first; on, it answers who has the key and nobody else; off, it is gone', async () => {
  const a = app(); assert.equal(a.k.now().state, 'off'); await assert.rejects(a.ask('ping'));
  assert.equal((await a.k.act('on')).state, 'on'); assert.equal((await a.ask('ping', {}, 'x')).status, 401);
  const i = await a.ask('initialize', { protocolVersion: '2025-11-25', clientInfo: { name: 'Open WebUI' } }); assert.equal(i.result.serverInfo.title, 'ArtLux Show'); assert.deepEqual([a.k.now().state, a.k.now().who], ['connected', 'Open WebUI']);
  const l = await a.ask('tools/list'); assert.deepEqual(l.result.tools.map((t) => t.name), ['look', 'check', 'find', 'design', 'now']); assert.ok(l.result.tools.every((t) => t.annotations.readOnlyHint));
  const c = await a.ask('tools/call', { name: 'look', arguments: { what: 'states' } }); assert.match(c.result.content[0].text, /It starts in "Attract"/); assert.equal((await a.ask('tools/call', { name: 'look', arguments: { what: 'nothing of it' } })).result.isError, true);
  assert.ok(!JSON.stringify(a.told).includes(a.k.text('key')), 'the key is never told to a window'); await a.k.act('off'); await assert.rejects(a.ask('ping'));
});
test('NEVER in a broadcast, also when it was left on', async () => {
  const a = app(); await a.k.act({ atStart: true }); const b = app({ file: a.file, barred: 'never in a broadcast' }); await b.k.act('on'); assert.equal(b.k.now().state, 'off'); await assert.rejects(b.ask('ping'));
});
test('what is chosen stays on this PC: port, key, at the start; a new key shuts the old one out', async () => {
  const a = app(); await a.k.act('on'); const key = a.k.text('key'); await a.k.act({ atStart: true }); await a.k.act({ port: 45990 }); assert.equal(a.k.now().state, 'on'); a.k.stop();
  const b = app({ file: a.file }); await b.k.act('state'); assert.deepEqual([b.k.now().state, b.k.now().port, b.k.text('key') === key], ['on', 45990, true]); await b.k.act('new-key'); assert.equal((await b.ask('ping', {}, key)).status, 401); assert.equal((await b.ask('ping')).status, 200);
  for (const port of [80, 70000, 1.5, '45000']) { await b.k.act({ port }); assert.equal(b.k.now().port, 45990); }
});
test('proposals: neither named nor taken until the person allows them, and that is kept on this PC', async () => {
  const tool = { name: 'propose', title: 'P', description: 'd', inputSchema: { type: 'object' }, proposes: true, run: () => 'shown' }; const file = path.join(tmp, 'prop.json'); let k;
  const reg = { all: () => [tool], register() {} }; const make = () => { const x = createKeeper({ file, port: 45990 + 7, barred: null, about: { info: { name: 'a', title: 'A', version: '1' }, instructions: 'read only' }, proposing: 'may propose', ask: (q) => { void answer(reg, q).then((a) => x.answer(a)); }, tell() {} }); keepers.push(x); return x; };
  k = make(); await k.act('on'); const ask = (method, params) => fetch(k.text('address'), { method: 'POST', headers: { ...META, Authorization: `Bearer ${k.text('key')}` }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) }).then((r) => r.json());
  assert.deepEqual((await ask('tools/list')).result.tools, []); assert.match(JSON.stringify(await ask('tools/call', { name: 'propose', arguments: {} })), /Unknown tool: propose/); assert.equal(k.now().propose, false);
  await k.act({ propose: true }); const [t] = (await ask('tools/list')).result.tools; assert.equal(t.name, 'propose'); assert.equal(t.annotations.readOnlyHint, false); assert.ok(!('proposes' in t)); assert.match(JSON.stringify(await ask('tools/call', { name: 'propose', arguments: {} })), /shown/);
  assert.equal((await ask('initialize', { protocolVersion: '2025-11-25', clientInfo: {} })).result.instructions, 'may propose'); k.stop(); k = make(); assert.equal(k.now().propose, true); await k.act({ propose: false }); k.stop();
});
test('a port that is taken is said; a window that does not answer too; who is quiet is not connected', async () => {
  const a = app(); await a.k.act('on'); const b = app({ port: a.k.now().port }); assert.match((await b.k.act('on')).trouble, /is used by another program/);
  const c = app({ deaf: true }); await c.k.act('on'); assert.equal((await c.ask('tools/list')).status, 500);
  const d = app({ quiet: 50 }); await d.k.act('on'); await d.ask('ping'); assert.equal(d.k.now().state, 'connected'); await new Promise((x) => setTimeout(x, 120)); assert.equal(d.k.now().state, 'on');
});

(async () => {
  let bad = 0;
  for (const [n, f] of tests) { try { await f(); console.log(`✓ ${n}`); } catch (e) { bad++; console.log(`✗ ${n}\n  ${e.stack?.split('\n').slice(0, 12).join('\n  ')}`); } }
  for (const k of keepers) k.stop();
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(bad ? `${bad} failed` : `assistant OK (${tests.length} tests)`); process.exit(bad ? 1 : 0);
})();
