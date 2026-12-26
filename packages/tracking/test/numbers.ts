// Every number that ArtLux Show makes out of tracking, as hashes: the proof that moving the code changed nothing.
//   node packages/tracking/test/numbers.ts                         the made-up walks and the takes of the repo, compared with numbers.json
//   node packages/tracking/test/numbers.ts --old [take.lblob …]    the code from before the move (out of git) beside today's, also on recordings that are not in the repo. Their names and numbers stay on the screen
//   node packages/tracking/test/numbers.ts --write                 a new numbers.json. Only when a change of behaviour is wanted, and said
import { createHash, type Hash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { badPackets, chance, oddMessages, walks, type Walk } from './walks.ts';

const here = path.dirname(fileURLToPath(import.meta.url)), root = path.join(here, '..', '..', '..');
export const REFERENCE = path.join(here, 'numbers.json');
/** The last commit with Show's code in one piece, before packages/tracking. */
const BEFORE = 'ddd8e608';
type Any = any; // Show's modules, as a bundle of either age.

/** `from`: a folder with plugins/lidar-tracking and src/main/transport/oscManager.ts. Here the repo, or the copy from before. */
export async function bundleOf(from: string): Promise<string> {
  const r = await build({
    entryPoints: [path.join(here, 'show-entry.ts')], bundle: true, write: false, format: 'cjs', platform: 'node', target: 'es2022', logLevel: 'silent',
    plugins: [{ name: 'show', setup(b) {
      b.onResolve({ filter: /^(\.\.\/){3}(plugins|src)\// }, a => ({ path: path.join(from, `${a.path.replace(/^(\.\.\/)+/, '')}.ts`) }));
      // The timeline and the socket are not what is measured: the test plays them, so that no port is opened.
      b.onResolve({ filter: /^(@\/services\/timeline|node:dgram)$/ }, a => ({ path: a.path, namespace: 'played' }));
      b.onLoad({ filter: /.*/, namespace: 'played' }, a => ({ loader: 'js', contents: a.path === 'node:dgram' ? 'export default { createSocket: () => window.socket };' : 'export const timeline = window.engine;' }));
    } }],
  });
  return r.outputFiles[0]!.text;
}

interface Stage { m: Any; at(now: number): void; image(): void; receive(p: Buffer): void; heard: Any[]; play(t: number): void; errors: number }
/** The modules anew, with a clock, a page and a network that the test holds in its hand. */
function stage(code: string, files: Record<string, Uint8Array> = {}): Stage {
  let now = 0, waiting: (() => void)[] = []; const on: Record<string, Any> = {}, heads: ((t: number) => void)[] = [], module = { exports: {} as Any };
  const st = { errors: 0, heard: [] as Any[] } as Stage;
  const window = { engine: { subscribe: (f: Any) => { heads.push(f); return () => {}; } }, socket: { on: (n: string, f: Any) => { on[n] = f; }, bind: () => {}, close: () => {} }, artlux: { readFile: async (p: string) => files[p] ?? null } };
  new Function('module', 'exports', 'require', 'window', 'performance', 'requestAnimationFrame', 'console', code)(module, module.exports, () => os, window, { now: () => now }, (f: Any) => waiting.push(f), { log: () => {}, warn: () => {}, error: () => { st.errors++; } });
  const m = st.m = module.exports;
  m.oscManager.start(1, (msgs: Any[]) => { st.heard.push(msgs); for (const x of msgs) { const v = x.args[0]; if (typeof v === 'number') m.trackingStore.ingest(x.address, v); } }); // as plugin.renderer.ts
  st.at = t => { now = t; }; st.image = () => { const w = waiting; waiting = []; for (const f of w) f(); }; st.play = t => heads.forEach(f => f(t));
  st.receive = p => on.message(p, { address: '127.0.0.1', port: 9 });
  return st;
}

/** Bit by bit: 0 and -0, NaN and the order of the keys count too. */
class Sum {
  h: Hash = createHash('sha256'); numbers = 0; #b = Buffer.alloc(9);
  add(v: unknown): void {
    if (typeof v === 'number') { this.numbers++; this.#b[0] = 1; this.#b.writeDoubleLE(v, 1); this.h.update(this.#b); }
    else if (v instanceof Map) { this.h.update(`M${v.size}`); for (const [k, x] of v) { this.add(k); this.add(x); } }
    else if (Array.isArray(v) || ArrayBuffer.isView(v)) { const a = v as ArrayLike<unknown>; this.h.update(`A${a.length}`); for (let i = 0; i < a.length; i++) this.add(a[i]); }
    else if (v && typeof v === 'object') { const e = Object.entries(v); this.h.update(`O${e.length}`); for (const [k, x] of e) { this.h.update(`${k}\0`); this.add(x); } }
    else this.h.update(`${typeof v}:${String(v)}\0`);
  }
  end(): string { return this.h.digest('hex'); }
}

const ZONES = [
  { id: 'left', name: 'Left', surface: 'SOL', u0: 0.05, v0: 0.2, u1: 0.4, v1: 0.8, minBlobs: 1 }, { id: 'back', name: 'Drawn from right to left', surface: 'SOL', u0: 0.95, v0: 0.9, u1: 0.5, v1: 0.1, minBlobs: 2 },
  { id: 'quick', name: 'Quick', surface: 'SOL', u0: 0.3, v0: 0, u1: 0.7, v1: 1, enterSec: 0, exitSec: 0 }, { id: 'wall', name: 'Wall', surface: 'MUR', u0: 0, v0: 0, u1: 0.5, v1: 1, enterSec: 0.5 }, { id: 'both', name: 'Both', surface: 'SOL_MUR', u0: 0.2, v0: 0.2, u1: 0.8, v1: 0.8 },
  { id: 'crowd', name: 'Crowd', surface: 'SOL', u0: 0, v0: 0, u1: 1, v1: 1, minBlobs: 4 }, { id: 'nowhere', name: 'Nowhere', surface: 'POSE', u0: 0, v0: 0, u1: 1, v1: 1 }];
const RULES = [{ zoneId: 'left' }, { zoneId: 'left', edge: 'exit' }, { zoneId: 'quick', edge: 'occupiedFor', seconds: 1.5 }, { zoneId: 'back', edge: 'emptyFor', seconds: 2 }, { zoneId: 'crowd', edge: 'countAtLeast', n: 3 }, { match: 'all', terms: [{ zone: 'left' }, { zone: 'back', edge: 'emptyFor', seconds: 1 }] }, { match: 'any', terms: [{ zone: 'wall' }, { zone: 'quick', not: true }] }, { zoneId: 'gone' }];
const SETTINGS = [
  { name: 'as at first', merge: false, radius: 0.8, smooth: 0.6, ahead: 50, look: {} },
  { name: 'merged', merge: true, radius: 0.8, smooth: 0.6, ahead: 50, look: { rotate: 90, flipH: true } },
  { name: 'merged, but not the wall, no smoothing', merge: true, radius: 0.8, apart: { MUR: false, SOL_MUR: false }, smooth: 0, ahead: 0, look: { rotate: 180, flipV: true, trailSeconds: 0.4 } },
  { name: 'merged wide, heavy smoothing', merge: true, radius: 1.2, smooth: 1, ahead: 120, look: { rotate: 270, blobSize: 0.1 } }];
const AREAS = ['SOL', 'MUR', 'SOL_MUR'];
const PARTS = ['store', 'people', 'zones', 'rules', 'smoothing'] as const;

export interface Numbers { images: number; numbers: number; hashes: Record<string, string>; /** To read, not to compare by hand: a hash says that something differs, these say roughly what. */ read: Record<string, unknown> }

function through(code: string, images: { now: number; put(s: Stage): void }[], set: typeof SETTINGS[number]): Numbers {
  const s = stage(code), { trackingStore: store, people, zones, zoneTriggers: rules, trackingRenderer: draw, blobClustering: cluster } = s.m, sums = Object.fromEntries(PARTS.map(p => [p, new Sum()])) as Record<typeof PARTS[number], Sum>;
  people.configure(set.merge, set.radius, set.apart); zones.configure(ZONES, undefined, 0.2, 0.5); draw.configure(set.smooth, set.ahead);
  let told = 0, entered = 0, most = 0; store.subscribe(() => { told++; });
  const lives = new Map<string, [number, number]>(); let last: Any[] = [];
  images.forEach(({ now, put }, i) => {
    s.at(now); put(s); s.image();
    const snap = store.snapshot();
    sums.store.add([snap, store.getActiveEntries(), store.getActiveBlobs('SOL').map(store.screenUV), store.getSurfaces(), store.getSurfaceTrack('SOL')]);
    people.refresh(now);
    sums.people.add([people.snapshot(), AREAS.map(a => [people.get(a), people.tally(a), people.closestPairM(a), people.isMerging(a)]), cluster.clusterSnapshot(snap, set.radius)]);
    zones.evaluate(now); sums.zones.add(zones.getStates());
    // A state of the show that is entered anew now and then: the rules remember per entry.
    const since = images[Math.floor(i / 500) * 500]!.now; sums.rules.add(RULES.map(r => rules.zoneTriggerFires(r, { nowSec: now / 1000, stateEnteredAtSec: since / 1000, held: false })));
    for (const a of AREAS) { const f = { id: a, content: { type: 'TRACKING', trackingSource: a, ...set.look } }; sums.smoothing.add([draw.sourceSize(a), draw.instances(f, now), i % 10 ? 0 : draw.trails(f, now, 1.2)]); }
    last = people.snapshot().surfaces; let n = 0;
    for (const x of last) for (const b of x.blobs) { n++; const k = `${x.surface}#${b.id}`, l = lives.get(k); if (l) l[1] = now; else lives.set(k, [now, now]); }
    most = Math.max(most, n);
  });
  entered = zones.getStates().reduce((n: number, z: Any) => n + z.enterSeq, 0);
  sums.store.add([told, s.errors]);
  const life = [...lives.values()].map(([a, b]) => b - a).sort((a, b) => a - b);
  return { images: images.length, numbers: PARTS.reduce((n, p) => n + sums[p].numbers, 0), hashes: Object.fromEntries(PARTS.map(p => [p, sums[p].end()])), read: { most, ids: lives.size, medianLifeMs: life.length ? Math.round(life[life.length >> 1]!) : 0, zonesEntered: entered, last: last.flatMap((x: Any) => x.blobs.slice(0, 1).map((b: Any) => [x.surface, b.id, b.tx, b.ty, b.heading ?? null])) } };
}
const ofWalk = (w: Walk) => w.images.map(({ now, packets }) => ({ now, put: (s: Stage) => packets.forEach(s.receive) }));

/** Read, looked up at many times, its curve, written again. */
function takeAsFile(code: string, bytes: Uint8Array): Numbers {
  const { m } = stage(code), t = m.trackingTake.parse(bytes), sum = new Sum(); if (!t) throw new Error('not a take');
  const end = t.frames.at(-1)?.t ?? 0; let images = 0;
  for (let x = -0.1; x < end + 0.2; x += 1 / 173) { sum.add(m.trackingTake.frameAt(t, x)); images++; }
  sum.add([m.trackingTake.buildDensity(t.frames), m.trackingTake.buildDensity(t.frames, 7), m.trackingTake.serialize(t)]);
  return { images, numbers: sum.numbers, hashes: { take: sum.end() }, read: { frames: t.frames.length, seconds: end } };
}
/** In the timeline of Show, with somebody on the real floor before and after: the change of source is where people were left over once. */
async function takeOnTimeline(code: string, bytes: Uint8Array): Promise<Numbers> {
  const s = stage(code, { x: bytes }), { m } = s, sum = new Sum(), w = walks()[4]!, end = m.trackingTake.parse(bytes).duration;
  m.people.configure(true, 0.8); m.zones.configure(ZONES); m.trackingPlayback.setData({ clips: [{ kind: 'video', start: 0, duration: 99, path: 'y' }, { kind: 'tracking', start: 2, duration: Math.min(end, 12), inPoint: 0.5, path: 'x' }] }); await m.trackingTake.ensureLoaded('x'); m.trackingPlayback.start();
  const n = 60 * 18;
  for (let i = 0; i < n; i++) { const now = 1000 + i * 1000 / 60; s.at(now); w.images[i % w.images.length]!.packets.forEach(s.receive); s.play(i / 60); s.image(); m.people.refresh(now); m.zones.evaluate(now); sum.add([m.trackingStore.isReplaySource(), m.trackingStore.snapshot(), m.people.snapshot(), m.zones.getStates()]); }
  return { images: n, numbers: sum.numbers, hashes: { timeline: sum.end() }, read: { cached: !!m.trackingTake.getCached('x') } };
}
function recorded(code: string, w: Walk): Numbers {
  const s = stage(code), r = s.m.trackingRecorder; s.at(w.images[0]!.now); r.start();
  for (const i of w.images) { s.at(i.now); i.packets.forEach(s.receive); s.image(); }
  const { id: _, ...take } = r.stop(), sum = new Sum(); sum.add([take, s.m.trackingTake.serialize(take)]);
  return { images: w.images.length, numbers: sum.numbers, hashes: { recorded: sum.end() }, read: { frames: take.frames.length, fps: take.fps } };
}
function reading(code: string): Numbers {
  const s = stage(code), sum = new Sum(), all = badPackets(); s.at(5);
  for (const p of all) s.receive(p); sum.add(s.heard);
  const known = oddMessages.map(([a, v]) => s.m.trackingStore.ingest(a, v)); s.image(); sum.add([known, s.m.trackingStore.getSurfaces().map(s.m.trackingStore.getSurfaceTrack), s.m.trackingStore.snapshot()]);
  s.m.trackingStore.setReplaySource(true); sum.add([oddMessages.map(([a, v]) => s.m.trackingStore.ingest(a, v + 1)), s.m.trackingStore.snapshot()]);
  for (const bad of ['', '{', 'null', '{"frames":3}', '[]', '{"frames":[]}']) { const t = s.m.trackingTake.parse(new TextEncoder().encode(bad)); sum.add([t, t && s.m.trackingTake.frameAt(t, 1), t && s.m.trackingTake.buildDensity(t.frames)]); }
  sum.add(s.errors);
  return { images: all.length, numbers: sum.numbers, hashes: { reading: sum.end() }, read: { packets: all.length, messages: s.heard.flat().length, known: known.filter(Boolean).length } };
}
/** The filter on its own, as the 3D view uses it. */
function filter(code: string): Numbers {
  const { m } = stage(code), r = chance(7), sum = new Sum(); let now = 0;
  for (let i = 0; i < 3000; i++) { if (i === 1000) m.blobMotion.configure({ smoothing: 1, predictMs: 0 }); if (i === 2000) { m.blobMotion.reset(); m.blobMotion.configure({ smoothing: -1, predictMs: 200, ttl: 300 }); } now += r() < 0.02 ? 900 : r() * 40; m.blobMotion.ingest([0, 1, 2, 3].map(id => ({ surface: id % 2 ? 'A' : 'B', blob: { slot: id, id, tx: 0, ty: 0, u: r(), v: r(), updatedAt: r() < 0.5 ? now : 1 } })), now); sum.add(m.blobMotion.tick(now)); }
  return { images: 3000, numbers: sum.numbers, hashes: { filter: sum.end() }, read: {} };
}

/** Every recording that the repo holds. */
export const takesOfTheRepo = (): string[] => execFileSync('git', ['ls-files', '*.lblob'], { cwd: root, encoding: 'utf8' }).split('\n').filter(Boolean);

export async function numbers(code: string, takes: string[], made = true): Promise<Record<string, Numbers>> {
  const out: Record<string, Numbers> = {};
  for (const f of takes) {
    const bytes = new Uint8Array(fs.readFileSync(path.resolve(root, f))), t = JSON.parse(new TextDecoder().decode(bytes));
    out[`take ${f} | file`] = takeAsFile(code, bytes); out[`take ${f} | timeline`] = await takeOnTimeline(code, bytes);
    for (const set of SETTINGS) out[`take ${f} | ${set.name}`] = through(code, t.frames.map((x: Any) => ({ now: 1000 + x.t * 1000, put: (s: Stage) => s.m.trackingStore.applySnapshot(x.snap) })), set);
  }
  if (!made) return out;
  out['reading | packets, addresses, broken takes'] = reading(code); out['smoothing | alone'] = filter(code);
  const all = walks(); for (const w of all) for (const set of SETTINGS) out[`walk ${w.name} | ${set.name}`] = through(code, ofWalk(w), set);
  out['recorded | four, as a real sensor'] = recorded(code, all[10]!);
  return out;
}
export const differences = (a: Record<string, Numbers>, b: Record<string, Numbers>): string[] => [...new Set([...Object.keys(a), ...Object.keys(b)])].flatMap(k => !a[k] || !b[k] ? [`${k}: only on one side`] : a[k].images !== b[k].images || a[k].numbers !== b[k].numbers ? [`${k}: ${a[k].numbers} numbers, now ${b[k].numbers}`] : Object.keys(a[k].hashes).filter(h => a[k]!.hashes[h] !== b[k]!.hashes[h]).map(h => `${k}: ${h}\n    before ${JSON.stringify(a[k]!.read)}\n    now    ${JSON.stringify(b[k]!.read)}`));
export const today = (): Promise<string> => bundleOf(root);

/** `git archive` into a new folder of its own: nothing in the working copy is touched. */
export async function before(): Promise<string> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tracking-before-'));
  try {
    for (const f of execFileSync('git', ['ls-tree', '-r', '--name-only', BEFORE, 'plugins/lidar-tracking/src', 'src/main/transport/oscManager.ts'], { cwd: root, encoding: 'utf8' }).split('\n').filter(Boolean)) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), execFileSync('git', ['show', `${BEFORE}:${f}`], { cwd: root })); }
    return await bundleOf(dir);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), old = args.includes('--old'), extra = args.filter(a => !a.startsWith('--')).map(f => path.resolve(f));
  const now = await numbers(await today(), [...takesOfTheRepo(), ...extra]);
  if (args.includes('--write')) { if (extra.length) throw new Error('A recording from outside the repo must not end up in numbers.json.'); fs.writeFileSync(REFERENCE, `${JSON.stringify(now, null, 1)}\n`); }
  const was = old ? await numbers(await before(), [...takesOfTheRepo(), ...extra]) : JSON.parse(fs.readFileSync(REFERENCE, 'utf8')), bad = differences(was, now);
  if (extra.length && !old) throw new Error('Recordings from outside the repo have no kept numbers: add --old.');
  for (const [k, n] of Object.entries(now)) console.log(`${k}: ${n.images} images, ${n.numbers} numbers ${JSON.stringify(n.read)}`);
  console.log(bad.length ? `\nDIFFERENT:\n${bad.join('\n')}` : `\nThe same, bit by bit: ${Object.keys(now).length} runs, ${Object.values(now).reduce((n, x) => n + x.numbers, 0)} numbers.`);
  process.exitCode = bad.length ? 1 : 0;
}
