// Acceptance: the room engine against a false engine that is a REAL child process (written to a temporary folder):
// it speaks the protocol of serve.rs / runtime.rs and can die, hang, answer late, send half lines and garbage.
import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { autumn } from '@artlux/ix-contracts/fixtures';
import type { Project, RoomFrame, Layer } from '@artlux/ix-contracts';
import { startRoomEngine, toEngine, frameToEngine, startMemory } from '../src/index.ts';
import type { EngineEvent, EngineOptions, RoomEngineOptions } from '../src/index.ts';

const FAKE = `
const fs = require('fs'); const [log, mode] = process.argv.slice(2);
const note = m => fs.appendFileSync(log, JSON.stringify({ ...m, heardAt: Date.now() }) + '\\n');
const out = s => process.stdout.write(s);
const say = m => { const s = JSON.stringify(m) + '\\n';
  if (mode !== 'half') return out(s);
  const b = Buffer.from(s); queue = queue.then(() => new Promise(r => { out(b.subarray(0, b.length >> 1)); setTimeout(() => { out(b.subarray(b.length >> 1)); r(); }, 15); })); };
let queue = Promise.resolve(), ticks = 0, rest = '';
const junk = () => out('not json\\n{"type":\\n\\n\\r\\nnull\\n5\\n"x"\\n[1,2]\\n{"type":"sent","n":"many"}\\n{"type":"projOwns","owned":7}\\n{"type":"nothing"}\\n\\u0000\\u0001\\u00ff\\n' + 'x'.repeat(100000) + '\\n');
if (mode === 'refused') { process.stderr.write('no usable hardware adapter\\n'); process.exit(2); }
if (mode === 'garbage') junk();
say({ type: 'hello', adapter: 'Fàke é', backend: 'x', version: '0', pid: process.pid });
if (mode === 'dies') setTimeout(() => process.exit(1), 20);
let hung = false;
process.stdin.on('data', d => {
  const all = (rest + d).split('\\n'); rest = all.pop();
  for (const l of all) {
    const m = JSON.parse(l); note(m);
    if (hung) continue;
    if (m.quit) { if (mode === 'stubborn') continue; process.exit(0); }
    else if (m.ping) { if (mode === 'late') setTimeout(() => say({ type: 'pong', n: m.ping }), 1500); else say({ type: 'pong', n: m.ping }); }
    else if (m.type === 'doc') { say({ type: 'owns', rev: m.doc.rev, owns: true, why: '' });
      if (mode === 'badfile') for (const k of Object.keys(m.doc.sources)) if (m.doc.sources[k].path && m.doc.sources[k].path.includes('bad')) process.stderr.write('frame failed: surface ' + k + ': ' + m.doc.sources[k].path + ': cannot open\\n'); }
    else if (m.type === 'tick') { ticks++; if (mode === 'slow' && ticks === 1) { process.stdin.pause(); setTimeout(() => process.stdin.resume(), 1500); } if (mode === 'garbage') junk(); if (mode !== 'nodraw' || ticks < 3) say({ type: 'sent', n: ticks, d: 0, pps: 44, fps: 44, u: 1 }); if (mode === 'hang' && ticks === 3) hung = true; }
  }
});
process.stdin.on('end', () => { if (mode !== 'stubborn') process.exit(0); });
setInterval(() => {}, 1000);
`;

const root = mkdtempSync(join(tmpdir(), 'ix-accept-'));
const fakePath = join(root, 'fake.cjs');
writeFileSync(fakePath, FAKE);
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWpXqwAAAABJRU5ErkJggg==', 'base64');
const folder = join(root, 'project'); mkdirSync(join(folder, 'assets'), { recursive: true });
for (const n of ['a', 'b', 'bad']) writeFileSync(join(folder, 'assets', `${n}.png`), PNG);

const everyChild: ChildProcess[] = [], everyRoom: { stop(): Promise<void> }[] = [];
after(async () => {
  // A test that failed did not stop its room: a room left alone would start engines for ever and the run would never end.
  await Promise.race([Promise.all(everyRoom.map(r => r.stop())), sleep(4000)]);
  for (const c of everyChild) if (c.exitCode === null && c.signalCode === null) c.kill();
  setTimeout(() => { try { rmSync(root, { recursive: true, force: true }); } catch { /* left in temp */ } }, 50);
});

type Msg = Record<string, any>;
const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
async function until(what: string, f: () => unknown, ms = 30_000): Promise<void> {
  for (const end = Date.now() + ms; !f();) { assert.ok(Date.now() < end, `not in ${ms} ms: ${what}`); await sleep(10); }
}
const alive = (c: ChildProcess) => c.exitCode === null && c.signalCode === null;
let seq = 0;
function rig(modes: string[] = [], more: Partial<RoomEngineOptions> = {}) {
  const id = ++seq, events: EngineEvent[] = [], children: ChildProcess[] = [], logs: string[] = [], written: { at: number; line: string }[] = [], starts: number[] = [], ends: number[] = [];
  const room = startRoomEngine({ path: 'fake', folder, artnetPort: 45999, on: e => { events.push(e); },
    spawn: () => {
      const n = children.length, log = join(root, `heard-${id}-${n}.jsonl`);
      starts.push(performance.now());
      const c = spawn(process.execPath, [fakePath, log, modes[n] ?? 'ok'], { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
      // When a line was WRITTEN: when a busy child reads it says nothing about the pause between two writes.
      const write = c.stdin.write.bind(c.stdin) as (l: string) => boolean;
      c.stdin.write = ((l: string) => { written.push({ at: performance.now(), line: l }); return write(l); }) as typeof c.stdin.write;
      children.push(c); everyChild.push(c); logs.push(log); c.on('exit', () => ends.push(performance.now())); return c;
    }, ...more });
  everyRoom.push(room);
  const heard = (n = children.length - 1): Msg[] => existsSync(logs[n]!) ? readFileSync(logs[n]!, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l) as Msg) : [];
  return { room, events, children, heard, written, starts, ends, of: (type: string, n?: number) => heard(n).filter(m => m.type === type),
    text: () => events.map(e => e.text).join(' | ') };
}

const image = (file: string, opacity: number): Layer => ({ key: `image:${file}`, picture: { kind: 'image', file }, opacity });
const frame = (t: number, layers: Layer[] = [], level = 7): RoomFrame => ({ t, screens: { wall: layers, side: [] }, strips: { strip: Array.from({ length: 360 }, (_, i) => (i + level) % 256) }, problems: [] });
const project: Project = autumn();
const up = (r: ReturnType<typeof rig>) => until('engine up', () => r.room.engine.state === 'up');

describe('the room engine as a child process', { concurrency: true }, () => {
  it('settings, document, ticks in order; no document when nothing changed; a clean stop leaves no process', async () => {
    const r = rig(); await up(r);
    for (let i = 0; i < 20; i++) r.room.show(project, frame(i * 16, [image('assets/a.png', 1)], i));
    await until('20 ticks', () => r.of('tick').length === 20);
    const m = r.heard().filter(x => !x.ping);
    assert.deepEqual(m.slice(0, 3).map(x => x.type), ['output', 'doc', 'tick']);
    assert.equal(r.of('doc').length, 1);
    assert.equal(r.of('output').length, 1);
    const ticks = r.of('tick');
    ticks.forEach((k, i) => { assert.equal(k.rev, r.of('doc')[0]!.doc.rev); assert.deepEqual(k.lights['strip:0'], frame(0, [], i).strips.strip); });
    for (let i = 1; i < ticks.length; i++) assert.ok(ticks[i]!.t >= ticks[i - 1]!.t, 'time goes on');
    r.room.show(project, frame(400, [image('assets/a.png', 1), image('assets/b.png', 0.5)]));
    await until('a new document', () => r.of('doc').length === 2);
    assert.ok(r.of('doc')[1]!.doc.rev > r.of('doc')[0]!.doc.rev);
    await r.room.stop();
    assert.equal(r.children[0]!.exitCode, 0, 'it left by itself, on quit');
    assert.ok(r.heard().some(x => x.quit));
    assert.equal(r.room.engine.pid, null);
    assert.equal(r.room.engine.state, 'off');
  });

  it('after a death: a new engine hears settings, document and the last frame again, without the app doing anything', async () => {
    const r = rig(); await up(r);
    r.room.show(project, frame(100, [image('assets/a.png', 0.75)], 40));
    await until('first tick', () => r.of('tick').length === 1);
    const before = r.heard().filter(x => !x.ping);
    r.children[0]!.kill();
    await until('second engine has a tick', () => r.children.length === 2 && r.of('tick', 1).length >= 1);
    const again = r.heard(1).filter(x => !x.ping);
    assert.deepEqual(again.slice(0, 3).map(x => x.type), ['output', 'doc', 'tick']);
    assert.deepEqual({ ...again[0], heardAt: 0 }, { ...before[0], heardAt: 0 }, 'the same settings');
    assert.ok(again[1]!.doc.rev > before[1]!.doc.rev);
    assert.deepEqual(again[1]!.doc.sources, before[1]!.doc.sources);
    assert.deepEqual(again[2]!.lights, before[2]!.lights);
    assert.deepEqual(again[2]!.comp, before[2]!.comp);
    await r.room.stop();
    assert.ok(r.children.every(c => !alive(c)));
  });

  it('a changed room sends settings and document to the running engine', async () => {
    const r = rig(); await up(r);
    r.room.show(project, frame(0));
    const q = structuredClone(project); (q.room.outputs.strip as { host: string }).host = '127.0.0.2';
    r.room.show(q, frame(16));
    await until('second document', () => r.of('doc').length === 2);
    assert.equal(r.of('doc')[1]!.doc.controllers[0].ip, '127.0.0.2');
    assert.equal(r.of('output').length, 2);
    await r.room.stop();
  });

  it('an engine that hangs is killed and another one started', async () => {
    const r = rig(['hang']); await up(r);
    const timer = setInterval(() => r.room.show(project, frame(Date.now() % 1e6)), 50);
    try {
      await until('restarted', () => r.children.length === 2 && r.room.engine.state === 'up');
      assert.ok(!alive(r.children[0]!), 'the hung one is gone');
      assert.match(r.text(), /does not answer|draws nothing/);
      await until('ticks again', () => r.of('tick', 1).length > 2);
    } finally { clearInterval(timer); await r.room.stop(); }
    assert.ok(r.children.every(c => !alive(c)));
  });

  it('an engine that answers but draws nothing is started again', async () => {
    const r = rig(['nodraw']); await up(r);
    const timer = setInterval(() => r.room.show(project, frame(Date.now() % 1e6)), 50);
    try { await until('restarted', () => r.children.length === 2); assert.match(r.text(), /draws nothing/); }
    finally { clearInterval(timer); await r.room.stop(); }
  });

  it('answers that come 1.5 s late are not a hang', async () => {
    const r = rig(['late']); await up(r);
    await sleep(5500);
    assert.equal(r.children.length, 1, r.text());
    assert.equal(r.room.engine.state, 'up');
    await r.room.stop();
  });

  for (const mode of ['half', 'garbage']) it(`${mode} lines from the engine are survived`, async () => {
    const r = rig([mode]); await up(r);
    for (let i = 0; i < 5; i++) { r.room.show(project, frame(i * 16)); await sleep(20); }
    await until('lamps', () => r.events.some(e => e.kind === 'lamps' && e.owns));
    await until('counters', () => r.room.engine.stats.frames === 5 && r.room.engine.stats.universes === 1);
    await sleep(1300);
    assert.equal(r.children.length, 1);
    assert.match(r.text(), /Fàke é/);
    await r.room.stop();
    assert.equal(r.children[0]!.exitCode, 0);
  });

  it('a missing engine is said in plain words, and show() and stop() still work', async () => {
    const events: EngineEvent[] = [];
    const room = startRoomEngine({ path: join(root, 'no-such-engine.exe'), folder, on: e => { events.push(e); } });
    await until('missing', () => room.engine.state === 'missing');
    assert.match(events.map(e => e.text).join(' '), /not installed \(.*no-such-engine\.exe\)/);
    assert.doesNotThrow(() => room.show(project, frame(0)));
    await room.stop();
    assert.equal(room.engine.pid, null);
  });

  it('an engine that refuses (code 2) is not started again, and says why', async () => {
    const r = rig(['refused', 'refused']);
    await until('refused', () => r.room.engine.state === 'refused');
    await sleep(700);
    assert.equal(r.children.length, 1);
    await until('its reason', () => /refuses to start.*no usable hardware adapter/.test(r.text()));
    await r.room.stop();
  });

  it('stop kills an engine that ignores quit', async () => {
    const r = rig(['stubborn']); await up(r);
    let done = false;
    void r.room.stop().then(() => { done = true; });
    await until('stop is over', () => done);
    assert.ok(!alive(r.children[0]!));
  });

  it('stop between two starts starts nothing more', async () => {
    const r = rig(); await up(r);
    r.children[0]!.kill();
    await until('waiting to restart', () => r.room.engine.state === 'restarting');
    await r.room.stop();
    await sleep(900);
    assert.equal(r.children.length, 1);
  });

  it('stop({dark}) sends black lamps and black screens before quit; a plain stop does not', async () => {
    for (const dark of [true, false]) {
      const r = rig(); await up(r);
      r.room.show(project, frame(0, [image('assets/a.png', 1)], 99));
      await r.room.stop(dark ? { dark } : {});
      const m = r.heard().filter(x => !x.ping), last = m.filter(x => x.type === 'tick').at(-1)!;
      assert.equal(m.at(-1)!.quit, true);
      assert.equal(last.lights['strip:0'].every((v: number) => v === 0), dark);
      assert.equal(Object.values(last.comp['screen:wall']).some(v => (v as number) > 0), !dark);
    }
  });

  it('the dark image is given time to leave before quit', async () => {
    const r = rig(); await up(r);
    r.room.show(project, frame(0, [], 99));
    await r.room.stop({ dark: true });
    const quit = r.written.find(w => w.line.includes('"quit"'))!, tick = r.written.findLast(w => w.line.includes('"type":"tick"'))!;
    assert.ok(quit.at - tick.at >= 140, `quit came ${quit.at - tick.at} ms after the black frame`);
  });

  it('stop({dark}) while the engine is starting again waits for it and gives it the black frame', async () => {
    const r = rig(); await up(r);
    r.room.show(project, frame(0, [], 99));
    r.children[0]!.kill();
    await until('restarting', () => r.room.engine.state === 'restarting');
    await r.room.stop({ dark: true });
    assert.equal(r.children.length, 2);
    const last = r.of('tick', 1).at(-1)!;
    assert.ok(last.lights['strip:0'].every((v: number) => v === 0));
    assert.ok(r.children.every(c => !alive(c)));
  });

  it('an engine that is far behind is not given every frame', async () => {
    const r = rig(['slow']); await up(r);
    for (let i = 0; i < 6000; i++) r.room.show(project, frame(i));
    await until('the engine reads again', () => r.of('tick').length > 1);
    await sleep(1500);
    const n = r.written.filter(w => w.line.includes('"type":"tick"')).length;
    assert.ok(n < 5000, `${n} of 6000 frames were queued`);
    assert.equal(r.children.length, 1);
    await r.room.stop();
  });

  it('an engine that dies again and again is started less and less often', async () => {
    const r = rig(Array<string>(40).fill('dies'));
    // No count of starts in a stretch of real time, and no longest time: a busy PC only makes a wait LONGER.
    const said = () => r.events.flatMap(e => /It starts again in ([\d.]+) s/.exec(e.text)?.[1] ?? []);
    await until('the fourth death', () => said().length >= 4);
    assert.deepEqual(said(), ['0.2', '0.4', '0.8', '60']);
    // What it says is also what it waits. 15 ms: a timer and this clock are not the same one.
    const waited = r.starts.slice(1).map((at, i) => at - r.ends[i]!);
    assert.ok(waited.length === 3 && [200, 400, 800].every((ms, i) => waited[i]! >= ms - 15), `waited ${waited.map(Math.round).join(', ')} ms`);
    await sleep(500);
    assert.equal(r.children.length, 4, 'after the third death it rests');
    await r.room.stop();
  });

  it('a file the engine cannot open is named and left out', async () => {
    const r = rig(['badfile']); await up(r);
    r.room.show(project, frame(0, [image('assets/a.png', 1), image('assets/bad.png', 1)]));
    await until('the problem', () => /cannot open/i.test(r.text()));
    r.room.show(project, frame(16, [image('assets/a.png', 1), image('assets/bad.png', 1)]));
    await until('second document', () => r.of('doc').length === 2);
    const paths = Object.values(r.of('doc')[1]!.doc.sources as Record<string, { path?: string }>).map(s => s.path ?? '');
    assert.ok(paths.some(p => p.endsWith('a.png')) && !paths.some(p => p.endsWith('bad.png')), paths.join());
    await r.room.stop();
  });

  it('an output removed from the room goes dark', async () => {
    const r = rig(); await up(r);
    const displays = { wall: { x: 0, y: 0, width: 1920, height: 1080 } };
    r.room.displays(displays);
    r.room.show(project, frame(0, [image('assets/a.png', 1)], 200));
    await until('tick', () => r.of('tick').length === 1);
    const q = structuredClone(project); delete q.room.outputs.wall; delete q.room.outputs.strip;
    for (let i = 1; i < 40; i++) { r.room.show(q, { t: i * 16, screens: { side: [] }, strips: {}, problems: [] }); await sleep(10); }
    await until('new document', () => r.of('doc').length >= 2);
    const doc = r.of('doc').at(-1)!.doc;
    assert.ok(!doc.projectors.some((p: Msg) => p.id === 'wall'), 'no window left for the removed screen');
    assert.ok(!doc.surfaces.some((s: Msg) => s.id === 'screen:wall'));
    // The engine sends nothing at all for a lamp that is not in the document, and a lamp holds its last light:
    // black has to be SENT before the strip is forgotten.
    const black = r.of('tick').some(k => k.lights?.['strip:0']?.every((v: number) => v === 0));
    await r.room.stop();
    assert.ok(black, 'no black bytes were ever sent to the removed strip');
  });
});

describe('the translation (no process)', () => {
  const options: EngineOptions = { media: f => ({ path: `C:/p/${f}`, kind: f.endsWith('.mp4') ? 'mp4' : 'image', alpha: false, lastMs: 9000 }) };
  const base = toEngine(project, options);
  const film = (player: string, file: string, opacity: number): Layer => ({ key: `film:${player}`, picture: { kind: 'film', player, file, time: 1000, playing: true }, opacity });

  it('strip bytes are unchanged, whatever their values and order of colours', () => {
    for (const order of ['rgb', 'grb', 'bgr'] as const) {
      const q = structuredClone(project); (q.room.outputs.strip as { order: string }).order = order;
      const bytes = Array.from({ length: 360 }, (_, i) => (i * 37) % 256);
      const sent = frameToEngine(toEngine(q, options), startMemory(), { t: 0, screens: {}, strips: { strip: bytes }, problems: [] }, 0, options);
      assert.deepEqual((sent.tick.lights as Msg)['strip:0'], bytes);
    }
  });

  it('layers stay in order, bottom first, each with its opacity; 0 stays in the list', () => {
    const layers = [film('1/a/0', 'x.mp4', 1), image('y.png', 0), film('1/b/0', 'z.mp4', 0.25)];
    const sent = frameToEngine(base, startMemory(), frame(0, layers), 0, options);
    const doc = sent.doc!.doc as Msg;
    const drawn = doc.sources['screen:wall'].layers.map((l: Msg) => l.key) as string[];
    assert.deepEqual(drawn.map(k => doc.sources[k].path), ['C:/p/x.mp4', 'C:/p/y.png', 'C:/p/z.mp4']);
    assert.deepEqual(drawn.map(k => (sent.tick.comp as Msg)['screen:wall'][k]), [1, 0, 0.25]);
  });

  it('a fade keeps its players: the same sources, no new document, only the opacities move', () => {
    let memory = startMemory(), keys: string[] = [];
    for (let i = 0; i <= 10; i++) {
      const sent = frameToEngine(base, memory, frame(i * 100, [film('1/a/0', 'x.mp4', 1), film('1/b/0', 'x.mp4', i / 10)]), i * 100, options);
      memory = sent.memory;
      if (i === 0) keys = (sent.doc!.doc as Msg).sources['screen:wall'].layers.map((l: Msg) => l.key);
      else assert.equal(sent.doc, null, `frame ${i}`);
      assert.deepEqual(keys.map(k => (sent.tick.comp as Msg)['screen:wall'][k]), [1, i / 10]);
    }
    assert.equal(new Set(keys).size, 2, 'the same film twice, by two players, is two players');
  });
});
