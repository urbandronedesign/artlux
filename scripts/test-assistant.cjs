// The assistant of ArtLux Show, without the app: its four tools on the example projects, with faults put in on purpose, and its door
// over real HTTP with a false window. `npm run test:assistant`. The shared door has tests of its own (npm run ix assistant-door).
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict');
const ROOT = path.join(__dirname, '..'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'artlux-assistant-'));
const r = (p) => path.join(ROOT, p).replaceAll('\\', '/');
require('esbuild').buildSync({
  stdin: { contents: `export { createShowTools } from '${r('src/renderer/assistant/showTools.ts')}'; export { explainZoneTrigger } from '${r('plugins/lidar-tracking/src/zoneWords.ts')}';
    export { scrub } from '${r('plugins/assistant/src/scrub.ts')}'; export { createKeeper } from '${r('plugins/assistant/src/keeper.ts')}'; export { INSTRUCTIONS } from '${r('plugins/assistant/src/words.ts')}';
    export { answer } from '${r('plugins/assistant/src/plugin.renderer.ts')}'; export { HELP_REGISTRY } from '${r('src/renderer/help/registry.ts')}';`, resolveDir: ROOT, loader: 'ts' },
  bundle: true, platform: 'node', format: 'cjs', outfile: path.join(tmp, 'a.cjs'), logLevel: 'warning', alias: { '@artlux/assistant-door': r('packages/assistant-door/src/index.ts') },
});
const { createShowTools, explainZoneTrigger, scrub, createKeeper, INSTRUCTIONS, answer, HELP_REGISTRY } = require(path.join(tmp, 'a.cjs'));

const open = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'examples', f), 'utf8'));
const LIB = path.join(ROOT, 'resources/fixture-library'), cache = new Map();
const profile = (id) => { const f = id.split('/')[0]; if (!cache.has(f)) { const j = JSON.parse(fs.readFileSync(path.join(LIB, `${f}.json`), 'utf8')); cache.set(f, Array.isArray(j) ? j : j.profiles ?? Object.values(j)); } return cache.get(f).find((x) => x?.id === id); };
function desk(p, o = {}) {
  const tools = createShowTools({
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
  const l = await a.ask('tools/list'); assert.deepEqual(l.result.tools.map((t) => t.name), ['look', 'check', 'find', 'now']); assert.ok(l.result.tools.every((t) => t.annotations.readOnlyHint));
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
