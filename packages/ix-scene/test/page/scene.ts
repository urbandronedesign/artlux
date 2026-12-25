// The host in a page without the app: what scene-check.cjs and host.cjs drive.
import * as THREE from 'three';
import type { Picture, Value } from '@artlux/ix-contracts';
import { serverFiles } from './files.ts';
import { endsOf, readCode } from '../../src/file.ts';
import { aimAt, noShadow, stateOf, whatDiffers, whyNot } from './probe.ts';
import { readAbout, SceneHost, type SceneFiles, type SceneIn, type SceneOut } from '../../src/index.ts';

/** Scene files written in the test itself: folder → file → text. Everything else comes from the server. */
const written: Record<string, Record<string, string | Uint8Array>> = {};
const served = serverFiles();
const files: SceneFiles = {
  list: async folder => written[folder] ? Object.keys(written[folder]) : served.list!(folder),
  read: async path => { const [folder = '', ...rest] = path.split('/'), text = written[folder]?.[rest.join('/')]; return text === undefined ? served.read(path) : typeof text === 'string' ? new TextEncoder().encode(text) : text; },
};
const sheet = () => { const c = document.body.appendChild(document.createElement('canvas')); c.width = 960; c.height = 540; return c; };
let canvas = sheet();
const table = { width: 1660, height: 934 };
let host = new SceneHost(canvas, files);
/** A canvas keeps its state for ever: a second renderer on it would start from where the first one was. */
const fresh = (strict = false) => { host.dispose(); canvas.remove(); canvas = sheet(); host = new SceneHost(canvas, files, { strict }); };
const base = (): SceneIn => ({ t: 0, seed: 1, table, background: null, scene: null, layers: [], pucks: [], touches: [] });
const inner = () => host as unknown as { live: Map<string, { layer: { group: THREE.Object3D; view?: unknown; tap?: unknown; finger?: unknown } }> };
const med = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return { median: +(s[s.length >> 1] ?? 0).toFixed(2), worst: +(s.at(-1) ?? 0).toFixed(2) }; };
const pixels = (): Uint8Array => { const gl = host.renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, p = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, p); return p; };
/** How many pixels in a thousand differ by more than what rounding on the graphics card can do. */
const differ = (a: Uint8Array, b: Uint8Array): number => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.max(Math.abs(a[i]! - b[i]!), Math.abs(a[i + 1]! - b[i + 1]!), Math.abs(a[i + 2]! - b[i + 2]!)) > 3) n++; return n / (a.length / 4) * 1000; };
const pic = (run: number, node = 'layer'): Picture => ({ kind: 'scene', run, node });
const at = (p: Picture | null, weight: number): Picture | null => weight >= 1 ? p : { kind: 'mix', a: null, b: p, amount: weight };

/** Something in this layer that is not a number: three.js would simply not draw it, and nobody would know why. */
function broken(): string | null {
  for (const { layer } of inner().live.values()) {
    const v = layer.view as Record<string, number> | null | undefined;
    if (v && ![v.x, v.y, v.width].every(Number.isFinite)) return 'the view';
    let bad: string | null = null;
    layer.group.updateWorldMatrix(true, true);
    layer.group.traverse(x => {
      const o = x as THREE.Mesh & { instanceMatrix?: THREE.InstancedBufferAttribute }, name = o.name || o.type;
      if (bad) return;
      if (!o.matrixWorld.elements.every(Number.isFinite)) bad = `the place, turn or size of "${name}"`;
      for (const a of [o.geometry?.attributes.position?.array, o.instanceMatrix?.array]) if (a && !(a as Float32Array).every(Number.isFinite)) bad = `the shape of "${name}"`;
      for (const m of [o.material].flat()) if (m) {
        const num = (k: string, q: unknown) => { const l = typeof q === 'number' ? [q] : (q as { toArray?: () => unknown[] } | null)?.toArray?.() ?? []; if (l.some(n => typeof n === 'number' && Number.isNaN(n))) bad = `"${k}" of the material of "${name}"`; };
        for (const [k, q] of Object.entries(m)) num(k, q);
        for (const [k, u] of Object.entries((m as THREE.ShaderMaterial).uniforms ?? {})) num(k, u?.value);
      }
    });
    if (bad) return bad;
  }
  return null;
}

type Line = { ok: boolean; warn?: true; name: string; text: string };
const words = (e: Record<string, Value>): string => { const [i] = Object.entries(e); return i ? `${i[0]} = ${typeof i[1] === 'object' ? JSON.stringify(i[1]) : String(i[1])}` : 'the first values'; };
const sources = async (folder: string): Promise<[string, string][]> => Promise.all((await files.list!(folder)).filter(f => /\.m?js$/.test(f)).map(async f => [f, new TextDecoder().decode(await files.read(`${folder}/${f}`))] as [string, string]));
/** Where the code asks for chance or for the time of day: only there it is worth a guess. */
const chanceIn = (code: [string, string][]): string[] => code.flatMap(([f, text]) => readCode(text).code.split('\n').flatMap((l, n) => { const m = /\bMath\s*\.\s*random\b|\bDate\s*\.\s*now\b|\bperformance\s*\.\s*now\b|\bnew\s+Date\b/.exec(l); return m ? [`${m[0]} in ${f}, line ${n + 1}`] : []; }));

/** All pictures of one scene on one sheet: a check can say that nothing is wrong, never that it is what was wanted. */
function album() {
  const all: { name: string; c: HTMLCanvasElement }[] = [], W = 480, H = 270, T = 26;
  return {
    /** Directly after a draw: the canvas forgets its picture. */
    add(name: string, puck?: [number, number]) { const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(canvas, 0, 0, W, H); if (puck) { g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(puck[0] / table.width * W, puck[1] / table.height * H, 60 / table.width * W, 0, 7); g.stroke(); } all.push({ name, c }); },
    sheet(): string | null {
      if (!all.length) return null;
      const cols = Math.min(all.length, all.length > 12 ? 5 : all.length > 6 ? 4 : 3), out = document.createElement('canvas'), g = out.getContext('2d')!;
      out.width = cols * (W + 8) + 8; out.height = Math.ceil(all.length / cols) * (H + T + 8) + 8;
      g.fillStyle = '#26282c'; g.fillRect(0, 0, out.width, out.height); g.fillStyle = '#e8e8e8'; g.font = '16px sans-serif'; g.textBaseline = 'middle';
      all.forEach(({ name, c }, i) => { const x = 8 + i % cols * (W + 8), y = 8 + Math.floor(i / cols) * (H + T + 8); g.drawImage(c, x, y); g.fillText(name, x + 2, y + H + T / 2 + 2, W - 4); });
      return out.toDataURL('image/jpeg', 0.9);
    },
  };
}

/** scene-host.md §8, on one scene file. Gives the lines to print, and the sheet of its pictures. */
async function check(folder: string, as: 'layer' | 'background' | null = null) {
  fresh(true);
  const lines: Line[] = [], known = new Set<string>(), shots = album();
  const plainly = (text: string) => text.replace(`${folder}: `, '').replace(/\.* The layer is hidden until this is repaired\.$/, '');
  /** Each fault is said once, where it is met first: later it would only be the same one again. */
  const news = (list: Iterable<string>): string[] => { const out: string[] = []; for (const f of list) {
      const p = plainly(f), line = /\([^()]+, line \d+\)$/.exec(p)?.[0] ?? p, input = /inputs\.(.+) is not in scene\.json/.exec(p)?.[1];
      if (known.has(p) || known.has(line) || input && [...known].some(k => k.startsWith(`The input "${input}"`))) continue;
      known.add(p); known.add(line); out.push(p);
    }
    return out;
  };
  const say = (wrong: Iterable<string>, name: string, good = '') => { const all = [...wrong], fresh = news(all); if (fresh.length) for (const text of fresh) lines.push({ ok: false, name, text }); else if (!all.length) lines.push({ ok: true, name, text: good }); };
  const warn = (name: string, text: string) => { lines.push({ ok: true, warn: true, name, text }); };
  const breathe = () => new Promise<void>(q => setTimeout(q, 0));
  const code = await sources(folder).catch(() => [] as [string, string][]), about = await files.read(`${folder}/scene.json`).then(b => readAbout(new TextDecoder().decode(b)).about, () => null);
  await host.load([folder], table);
  const T = 7000, since = 1000;
  let asBackground = as === 'background', /** The pucks of every image that does not say otherwise. */ usual: [number, number][] = [];
  const frame = (o: { t?: number; inputs?: Record<string, Value>; weight?: number; layer?: boolean; touches?: SceneIn['touches']; pucks?: [number, number][] } = {}): SceneOut => {
    const p = at(pic(1), o.weight ?? 1), here = o.layer !== false;
    return host.draw({ ...base(), t: o.t ?? T, background: here && asBackground ? p : null, scene: here && !asBackground ? p : null, layers: here ? [{ run: 1, node: 'layer', file: folder, since, inputs: o.inputs ?? {} }] : [], pucks: (o.pucks ?? usual).map(([x, y], i) => ({ puck: (i + 1) as 1 | 2, at: { x, y }, angle: 30, turned: 30, state: 'here' as const })), touches: o.touches ?? [] });
  };
  const said = (r: SceneOut) => [...new Set(r.problems.map(p => p.text))], behind = /left .* behind/;
  /** What is left behind has its own test, at the end. */
  const faults = (r: SceneOut) => said(r).filter(f => !behind.test(f));
  /** The same image until every film stands on the moment asked: a film needs a little real time to find it. */
  const settled = async (o: Parameters<typeof frame>[0] = {}): Promise<SceneOut> => { let r = frame(o); for (let k = 0; k < 180; k++) { r = frame(o); if (k > 1 && r.measure.films.still && !r.waiting.length) break; await new Promise(q => setTimeout(q, 16)); } return r; };

  // A scene that brings its own light can only be the background.
  frame(); let first = frame(); // Twice: a shader is only refused while the first one is drawn.
  const lights: string[] = [];
  for (const { layer } of inner().live.values()) layer.group.traverse(o => { if ((o as THREE.Light).isLight) lights.push(`"${o.name || o.type}"`); });
  if (lights.length && as === null) { frame({ layer: false }); asBackground = true; frame(); first = frame(); }
  await settled();
  say(faults(first), `opens, as a ${asBackground ? 'background' : 'layer'}`);
  if (lights.length && as === null) warn('light', `it brings ${[...new Set(lights)].join(', ')}, so it was tried as a background. Is it for a block? Then take the light out: only the background lights the table.`);
  if (!inner().live.size) return { lines, sheet: null };
  // Some scenes show nothing until a puck lies there: then it lies there for all that follows, or every picture would be empty.
  const middle: [number, number] = [table.width / 2, table.height / 2];
  { const p = pixels(); frame({ layer: false }); const nothing = pixels(), alone = differ(nothing, p); if (alone < 0.1) { usual = [middle]; await settled(); if (differ(nothing, pixels()) - alone < 0.1) { usual = []; await settled(); } } else await settled(); }
  const shot = (name: string, puck = usual[0]) => shots.add(usual.length ? `${name}, with a puck` : name, puck);
  shot('the first values');
  const now = () => stateOf([...inner().live.values()][0]!.layer.group, host.renderer), wanted = now(), different = (a = now(), b = wanted) => { const d = whatDiffers(a, b); return d ? ` ${d}.` : ''; };
  const want = pixels(), unlike = (p = pixels()) => differ(want, p);
  const luck = chanceIn(code), guess = luck.length ? ` Is it ${luck.slice(0, 3).join(', ')}? Use the "random" given to layer().` : ' Does update() add to what was there (x += …)? Or is something kept outside layer(), from one layer to the next?';

  frame({ layer: false }); await settled(); const again = unlike();
  let lucky = again > 0.2;
  if (!lucky) { await host.reload(folder); await settled(); lucky = unlike() > 0.2; }
  say(lucky ? [`${unlike().toFixed(1)} pixels in 1000 differ${again > 0.2 ? '' : ' after a reload'}.${different()}${guess}`] : [], 'made again: the same picture');
  if (luck.length && !lucky) warn('chance', `${luck.join(', ')}: with the first values it changes nothing here. After a reload it would be another one: use the "random" given to layer().`);

  // Every input at its two ends, one after another. For a text the words of the code are tried: what changes nothing says nothing.
  const ends = about ? endsOf(about) : [], texts = new Map<string, string[]>();
  for (const i of about?.inputs ?? []) if (i.kind === 'text') {
    const some = [...new Set(code.flatMap(([, text]) => [...text.matchAll(/(['"])([\p{L}\d][\p{L}\d _-]{0,24})\1|([\p{L}_$][\p{L}\d_$]*)\s*:/gu)].map(m => m[2] ?? m[3]!)))].filter(w => w !== i.value).slice(0, 80);
    const words: string[] = []; texts.set(i.name, words);
    let n = 0; for (const w of some) { if (n >= 6) break; frame({ t: T - 400, inputs: { [i.name]: w } }); const r = frame({ inputs: { [i.name]: w } }); if (faults(r).length === 0 && unlike() > 0.2) { ends.push({ [i.name]: w }); words.push(w); n++; } }
    // The others are used up: what they left behind must not be counted on the next ones.
    frame({ layer: false });
  }
  const wrong = new Set<string>(), kept: string[] = [], drawnFor = new Map<string, Uint8Array[]>();
  for (const e of [{}, ...ends]) {
    const name = words(e);
    for (const t of [since, T, since + 3_600_000]) { for (const f of faults(frame({ t, inputs: e }))) wrong.add(f); const b = broken(); if (b && ![...wrong].some(w => w.startsWith(b))) wrong.add(`${b} is not a number, with ${ends.length ? name : 'the first values'}, ${((t - since) / 1000).toFixed(0)} s after its start.`); }
    if (!Object.keys(e).length) continue;
    frame({ layer: false }); await settled({ inputs: e });
    // Of a text only what looks clearly different: six titles that differ in a word tell the author nothing.
    { const i = Object.keys(e)[0]!, before = drawnFor.get(i) ?? [], p = pixels(); if (!texts.has(i) || !before.length || before.length < 4 && before.every(b => differ(b, p) > 25)) { shot(name); drawnFor.set(i, [...before, p]); } }
    if (lucky || kept.length || wrong.size) continue;
    const alone = pixels(), fresh = now();
    const late = () => differ(alone, pixels()) > 0.2;
    // There and back again: a layer that was told something else before must show the same as one that starts now.
    frame({ layer: false }); frame({ t: T - 500 }); frame({ t: T - 16 }); await settled({ inputs: e });
    if (!late()) { frame({ layer: false }); frame({ t: T - 500 }); frame({ t: T - 480, inputs: e }); await settled({ inputs: e }); } // Something that began at the change.
    if (late()) kept.push(`after ${name} arrived in the middle, ${differ(alone, pixels()).toFixed(1)} pixels in 1000 are not as in a layer that starts with it.${different(now(), fresh)}`);
    else { frame({ t: T - 16, inputs: e }); await settled(); if (unlike() > 0.2) kept.push(`after ${name} and back to the first value, ${unlike().toFixed(1)} pixels in 1000 differ.${different()}`); }
  }
  say(wrong, `${ends.length} values of inputs, and one hour later`);

  // A change half done, when the scene takes the three outputs of a Transition (README.md, "A soft change"): at its two ends one sees only one side of it.
  const called = (w: RegExp) => about?.inputs.find(i => w.test(i.name)), [change, from, to] = [called(/^change$/i), called(/^before$/i), called(/^now$/i)];
  if (change?.kind === 'number' && from && to && from.kind === to.kind) {
    const all = to.kind === 'choice' ? to.choices ?? [] : to.kind === 'text' ? [from.value, ...(texts.get(to.name) ?? []), ...(texts.get(from.name) ?? []), 'One text', 'Another'].filter(w => w !== '') : endsOf({ ...about!, inputs: [to] }).map(e => Object.values(e)[0]!);
    const [a, b] = [all[0], all.find(w => JSON.stringify(w) !== JSON.stringify(all[0]))], half = ((change.min ?? 0) + (change.max ?? 1)) / 2;
    if (a !== undefined && b !== undefined) { frame({ layer: false }); const r = await settled({ inputs: { [from.name]: a, [to.name]: b, [change.name]: half } }); say(faults(r), 'a change half done'); shot(`${change.name} = ${half}, from ${JSON.stringify(a)} to ${JSON.stringify(b)}`); }
  }

  // A past: other times, other values, pucks, half seen, unseen. Then the first moment again.
  if (!lucky && !kept.length) { for (let k = 0; k < 40; k++) frame({ t: since + k * 137, inputs: ends[k % (ends.length || 1)] ?? {}, weight: [1, 0.5, 0, 0.2][k % 4]!, pucks: k % 3 ? [[300 + k * 20, 400]] : [] }); await settled(); if (unlike() > 0.2) kept.push(`${unlike().toFixed(1)} pixels in 1000 differ from a layer that starts now.${different()}`); }
  if (!lucky) say(kept.map(k => `${k} update() must compute everything from t and the inputs, and remember nothing from the image before. A soft change comes in by an input: README.md, "Recipes".`), 'after another past: the same picture');

  frame({ layer: false }); const empty = pixels(), bad: string[] = [], seen: number[] = [];
  for (const weight of [0, 0.5, 1]) { const r = await settled({ weight }); bad.push(...faults(r)); if (weight === 0.5) shot('half faded. The fine grain is intended'); seen.push(differ(empty, pixels())); }
  if (seen[0]! > 0.2) bad.push('With weight 0 something is still seen.');
  if (seen[2]! > 1 && seen[1]! < 0.2) bad.push('With weight 0.5 nothing is seen.');
  say(bad, 'weight 0, 0.5 and 1');
  if (seen[2]! < 0.1 && !known.size) warn('empty', 'nothing is seen with the first values, also not with a puck. Is that wanted?');

  const round: string[] = [], { width: w, height: h } = table;
  // The puck of the picture stands where most is to be seen.
  let mx = 0, my = 0, sum = 0;
  for (let i = 0; i < want.length; i += 16) { const k = i / 4, v = Math.abs(want[i]! - empty[i]!) + Math.abs(want[i + 1]! - empty[i + 1]!) + Math.abs(want[i + 2]! - empty[i + 2]!); sum += v; mx += v * (k % canvas.width); my += v * (canvas.height - 1 - Math.floor(k / canvas.width)); }
  const best: [number, number] = sum ? [mx / sum / canvas.width * w, my / sum / canvas.height * h] : [w / 2, h / 2];
  for (const pucks of [[[0, 0]], [[w, h]], [[w * 0.3, h * 0.4], [w * 0.7, h * 0.6]], [best]] as [number, number][][]) { const r = await settled({ pucks }); round.push(...faults(r)); const b = broken(); if (b) round.push(`${b} is not a number, with a puck at ${pucks[0]!.map(Math.round).join(', ')}.`); }
  if (!usual.length || Math.hypot(best[0] - middle[0], best[1] - middle[1]) > 100) shots.add(`a puck at ${best.map(Math.round).join(', ')}`, best);
  say(round, 'pucks');

  await settled();
  const pale = new Set<string>();
  for (const { layer } of inner().live.values()) layer.group.traverse(o => { const w = noShadow(o); if (w) pale.add(w); });
  for (const w of [...pale].slice(0, 3)) warn('shadow', w);
  // A finger on every part of the table: what it sends must be announced, and what is announced must be possible.
  const sent = new Set<string>(), touch = new Set<string>(), events = about?.events ?? [];
  let marked = false, listens = false;
  for (const { layer } of inner().live.values()) { layer.group.traverse(o => { marked ||= o.userData.touch === true; }); listens ||= !!(layer.tap || layer.finger); }
  for (let y = 0; y < 14; y++) for (let x = 0; x < 24; x++) {
    const p = { x: (x + 0.5) * table.width / 24, y: (y + 0.5) * table.height / 14 }, r = frame({ touches: [{ kind: 'finger', id: 1, phase: 'down', at: p }, { kind: 'finger', id: 1, phase: 'up', at: p }] });
    for (const e of r.events) sent.add(e.pin);
    for (const f of faults(r)) touch.add(f);
  }
  // Then on each thing that is marked, wherever it stands now: a small one falls between the others, and some are only there with a puck, or for one value.
  type Eyes = { camera: THREE.Camera; find(at: { x: number; y: number }): { hit: { object: THREE.Object3D } } | null };
  const eyes = host as unknown as Eyes, met = new Set<THREE.Object3D>(), missed = new Map<THREE.Object3D, string>(), things = () => { const l: THREE.Object3D[] = []; for (const { layer } of inner().live.values()) layer.group.traverse(o => { if (o.userData.touch === true) l.push(o); }); return l.slice(0, 200); };
  const aim = (o: Parameters<typeof frame>[0]) => {
    frame(o);
    for (const thing of things()) if (!met.has(thing)) {
      const a = aimAt(thing, eyes.camera, table), inside = a.at.filter(p => p.x >= 0 && p.y >= 0 && p.x <= table.width && p.y <= table.height);
      let under: THREE.Object3D | null = null;
      const p = inside.find(q => { const f = eyes.find(q)?.hit.object ?? null; if (f !== thing) under ??= f; return f === thing; });
      if (!p) { if (!missed.has(thing)) missed.set(thing, whyNot(a, under, table)); continue; }
      met.add(thing);
      const r = frame({ ...o, touches: [{ kind: 'finger', id: 1, phase: 'down', at: p }, { kind: 'finger', id: 1, phase: 'up', at: p }] });
      for (const e of r.events) sent.add(e.pin);
      for (const f of faults(r)) touch.add(f);
    }
  };
  const two: [number, number][] = [[w * 0.3, h * 0.4], [w * 0.7, h * 0.6]];
  for (const pucks of [[], [best], two]) aim({ pucks });
  for (const e of ends) for (const pucks of [[], two]) if (things().some(o => !met.has(o))) aim({ pucks, inputs: e });
  await settled();
  const never = events.filter(e => !sent.has(e)), names = (l: Iterable<THREE.Object3D>) => { const all = [...new Set([...l].map(o => `"${o.name || o.type}"`))]; return `${all.slice(0, 4).join(', ')}${all.length > 4 ? ' …' : ''}`; };
  if (events.length && !marked) touch.add(`scene.json announces ${events.map(e => `"${e}"`).join(', ')}, but nothing can be touched. Write thing.userData.touch = true.`);
  else if (events.length && !listens) touch.add(`scene.json announces ${events.map(e => `"${e}"`).join(', ')}, but there is no tap(hit, emit) beside update().`);
  say(touch, `taps: 336 over the table${met.size ? `, and one on ${met.size === 1 ? 'the thing' : `each of the ${met.size} things`} marked "touch"` : ''}`, sent.size ? `sent: ${[...sent].join(', ')}.` : '');
  const out = things().filter(o => !met.has(o)), reasons = new Map<string, THREE.Object3D[]>();
  for (const o of out) { const y = missed.get(o)!; reasons.set(y, [...reasons.get(y) ?? [], o]); }
  if (!known.size) for (const [y, l] of [...reasons].slice(0, 4)) warn('cannot be touched', `${names(l)}: ${y}. Tried with and without pucks${ends.length ? ', and with each value of the inputs' : ''}.`);
  if (never.length && marked && listens && !known.size) warn('events', `never sent: ${never.join(', ')}.${met.size ? ` The finger did reach ${names(met)}: does tap() call emit('${never[0]}')?` : ''}`);
  await breathe();

  const count = () => { const i = host.renderer.info; return { shapes: i.memory.geometries, textures: i.memory.textures, shaders: i.programs?.length ?? 0 }; }, heap = () => { (globalThis as { gc?: () => void }).gc?.(); return (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? 0; };
  frame({ layer: false }); for (let k = 0; k < 6; k++) { frame(); frame({ weight: 0.5 }); frame({ t: T + 40 }); frame({ layer: false }); }
  const left = said(frame()).filter(f => behind.test(f)), before = count(), h0 = heap();
  if (!left.length) for (let k = 0; k < 200; k++) { frame({ layer: false }); for (let n = 0; n < 3; n++) frame({ t: T + k + n, weight: k % 2 ? 1 : 0.5 }); if (k % 20 === 19) await breathe(); }
  const more = said(frame()), after = count(), mb = (heap() - h0) / 1e6, grew = left.length ? [] : (['shapes', 'textures', 'shaders'] as const).filter(k => after[k] > before[k] + 2).map(k => `${after[k] - before[k]} ${k} more on the graphics card after 200 layers.`);
  say([...left, ...more, ...grew], 'made and thrown away 200 times', `${mb.toFixed(1)} MB more in the page.`);

  const ms: number[] = [];
  for (let k = 0; k < 300; k++) { ms.push(frame({ t: T + k * 16.7 }).measure.update); if (k % 30 === 29) await breathe(); }
  const m = med(ms.slice(20));
  say(m.median < 4 ? [] : [`median ${m.median} ms, worst ${m.worst} ms: all scenes together have 16 ms for one image.`], 'less than 4 ms of processor', `median ${m.median} ms, worst ${m.worst} ms.`);
  return { lines, sheet: shots.sheet() };
}

// Not Object.assign: it would read `host` once, now.
Object.defineProperties(window, Object.getOwnPropertyDescriptors({ ready: true, THREE, check, med, pixels, differ, pic, at, base, inner, written, table, get canvas() { return canvas; }, get host() { return host; }, fresh }));
