import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dimLight, keptProfile, LIGHT, LIBRARY, lightLooks, lightPins, lightPlan, litLight, packLight, plainProfile, PLAIN_LIGHTS, type LightMode, type LightOut, type LightProfile } from '@artlux/ix-contracts';
/** Processor time of this process, in ms: what others do on the PC does not count, slow code does. */
const cpu = () => { const u = process.cpuUsage(); return (u.user + u.system) / 1000; };

const at = (p: string) => fileURLToPath(new URL(p, import.meta.url)), lib = at('../../../resources/fixture-library/');
const all: LightProfile[] = readdirSync(lib).filter(f => f.endsWith('.json') && !/^(index|MANIFEST)\.json$/.test(f)).flatMap(f => JSON.parse(readFileSync(lib + f, 'utf8')) as LightProfile[]);
const light = (profile: LightProfile, mode = profile.modes[0]!.key, more: Partial<LightOut> = {}): LightOut => ({ kind: 'light', name: 'L', profile, mode, host: '127.0.0.1', universe: 0, channel: 1, protocol: 'artnet', ...more });
const each = (f: (p: LightProfile, m: LightMode, o: LightOut, where: string) => void) => { let n = 0; for (const raw of all) { const p = keptProfile(raw); for (const m of p.modes) { n++; f(p, m, light(p, m.key), `${p.id} ${m.key}`); } } return n; };
const pack = (o: LightOut, input: Record<string, unknown> = {}) => packLight(o, input, new Set(Object.keys(input))).bytes;
const of = (id: string) => keptProfile(all.find(p => p.id === id)!);

test('the joined file is what ArtLux Show has now', () => { execFileSync(process.execPath, [at('../scripts/show-lights.cjs'), '--check']); });

/** The real sources of Show, built here and now, asked as its frame loop asks them (frameEngine.ts): authored values under a clip and a colour, both by role. */
async function show() {
  const { buildSync } = createRequire(import.meta.url)('esbuild') as { buildSync(o: object): { outputFiles: { text: string }[] } }, dir = at('../../../src/renderer/services');
  const text = buildSync({ stdin: { contents: "export * as pack from './profilePack'; export * as colour from './colorEngine'; export * as signal from './fixtureSignal';", resolveDir: dir, loader: 'ts' }, bundle: true, write: false, format: 'esm' }).outputFiles[0]!.text;
  return await import(`data:text/javascript;base64,${Buffer.from(text).toString('base64')}`) as any;
}
/** The ONE difference from ArtLux Show that is meant: a pan or tilt in degrees whose default is 0 rests in the middle. Said here from the library alone, not by the code that is tested. */
const AHEAD = (p: LightProfile, m: LightMode) => Object.fromEntries(p.channels.filter(c => ['pan', 'tilt'].includes(c.role) && c.default === 0 && c.unit === 'deg' && !c.ranges && m.slots.some(s => s?.channelKey === c.key)).map(c => [c.key, 0.5])) as Record<string, number>;
test('the whole library: the same values give the bytes that ArtLux Show puts on the wire', async () => {
  const { pack: P, colour: C } = await show(); let seed = 7, bytes = 0; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const n = each((p, m, o, where) => {
    const raw = all.find(x => x.id === p.id)!, mode = raw.modes[p.modes.indexOf(m)]!, plan = lightPlan(p, m);
    const bytesOf = (dmx: Record<string, number>, role?: (id: string, c: { role: string; key: string }) => number | undefined) => { const out: number[] = []; P.packProfiled({ id: 'f', dmx }, raw, mode, (b: number) => out.push(b), role); return out; };
    // Nothing used: every channel as Show leaves an untouched light, but for what gives light.
    const dark = Object.fromEntries([...plan.dims.map(d => [d.key, d.off]), ...plan.emit.map(c => [c.key, 0]), ...plan.shut, ...Object.entries(AHEAD(p, m))]) as Record<string, number>;
    assert.deepEqual(pack(o), bytesOf(dark), where);
    for (let round = 0; round < 3; round++) {
      const rgb = [rnd(), rnd(), rnd()] as [number, number, number], top = Math.max(...rgb), dim = rnd(), input: Record<string, unknown> = { Dimmer: dim, Colour: { r: rgb[0], g: rgb[1], b: rgb[2] } }, clip: Record<string, number> = {}, own: Record<string, number> = {};
      for (const [name, d] of plan.drives) {
        const c = d.keys[0];
        if (!c || plan.wakes.has(name) || plan.shut.has(c.key) || ['colorWheel', 'colorTemp', 'cyan', 'magenta', 'yellow'].includes(c.role) && round) continue;
        if (d.bands) { const l = [...d.bands], pick = l[Math.floor(rnd() * l.length)]!; input[name] = pick[0]; for (const k of d.keys) delete clip[k.key], own[k.key] = P.valueForRange(c.ranges!.find((r, i) => [...d.bands!.keys()][i] === pick[0])!); }
        // A place in the unit of the channel goes the way of a clip of Show: degrees of pan and tilt, never a part of the range.
        else if (c.min !== undefined && c.max !== undefined) { const v = c.min + (c.max - c.min) * rnd(); input[name] = v; for (const k of d.keys) delete own[k.key], clip[k.key] = v; }
        else { const v = rnd(); input[name] = v * d.pin.max!; for (const k of d.keys) delete clip[k.key], own[k.key] = v; }
      }
      const grey = Math.min(...rgb) / top > 0.85; if (grey && plan.wheel) continue;
      const made = plan.colour ? C.realiseColor(raw, mode, { kind: 'rgb', rgb: rgb.map(x => x / top) }) as Record<string, number> : {}, level = plan.colour ? dim * top : dim, by: Record<string, number> = { ...dark };
      for (const d of plan.dims) by[d.key] = d.from + (d.to - d.from) * level;
      for (const [k, v] of plan.open) if (plan.wakes.size) by[k] = v ?? (plan.dims.length || plan.emit.length ? p.channels.find(c => c.key === k)!.default : plan.shut.get(k)!);
      if (!plan.colour) for (const e of plan.emit) by[e.key] = 1;
      if (!plan.dims.length) for (const e of plan.emit) if (!Object.hasOwn(made, e.role)) by[e.key] = by[e.key]! * level;
      const got = pack(o, input), want = bytesOf({ ...by, ...own }, (_id, c) => { if (Object.hasOwn(own, c.key)) return undefined; const v = made[c.role]; return v !== undefined && plan.wakes.size ? (plan.emit.some(e => e.key === c.key) && !plan.dims.length ? v * level : v) : clip[c.key]; });
      bytes += got.length; assert.deepEqual(got, want, `${where} ${JSON.stringify(input)}`);
    }
  });
  assert.equal(n, all.reduce((a, p) => a + p.modes.length, 0)); assert.ok(n >= 1700 && bytes > 40000, `${n} modes, ${bytes} bytes`);
});

test('a head that nobody turns looks straight ahead, in these modes and nowhere else', async () => {
  const { pack: P } = await show(); let modes = 0, pans = 0, tilts = 0;
  each((p, m, o, where) => {
    const plan = lightPlan(p, m), raw = all.find(x => x.id === p.id)!, mode = raw.modes[p.modes.indexOf(m)]!, theirs: number[] = [], ours = pack(o), moved = AHEAD(p, m);
    P.packProfiled({ id: 'f', dmx: Object.fromEntries([...plan.dims.map(d => [d.key, d.off]), ...plan.emit.map(c => [c.key, 0]), ...plan.shut]) }, raw, mode, (b: number) => theirs.push(b));
    m.slots.forEach((s, i) => { if (s && Object.hasOwn(moved, s.channelKey)) { assert.equal(theirs[i], 0, where); assert.equal(ours[i], s.byte ? 0 : 128, `${where} ${i}`); } else assert.equal(ours[i], theirs[i], `${where} ${i}`); });
    const keys = Object.keys(moved); if (!keys.length) return; modes++;
    const c = (role: string) => p.channels.filter(x => keys.includes(x.key) && x.role === role), look = lightLooks(o, ours)[0]!; pans += +!!c('pan').length; tilts += +!!c('tilt').length;
    if (c('pan').length) assert.ok(Math.abs(look.panTurn) < 2, where); if (c('tilt')[0] === p.channels.find(x => x.role === 'tilt' && m.slots.some(s => s?.channelKey === x.key))) assert.ok(Math.abs(look.tiltTurn) < 2, where);
    for (const [name, d] of plan.drives) if (d.keys.some(k => keys.includes(k.key)) && !d.bands) {
      const k = d.keys[0]!; assert.equal(d.pin.value, (k.min! + k.max!) / 2, `${where} ${name}`);
      // What the pin shows is what goes out, also when somebody writes just that.
      assert.deepEqual(pack(o, { [name]: d.pin.value }), ours, `${where} ${name}`); assert.deepEqual(pack(o, { [name]: null }), ours, where);
      const one = pack(o, { [name]: k.min!, ...(plan.lamp && { Dimmer: 1 }) }), at = m.slots.flatMap((s, i) => (d.keys.some(x => x.key === s?.channelKey) ? [i] : [])), sees = (b: number[]) => at.map(i => b[i]);
      for (const b of [dimLight(o, one, 0.5), dimLight(o, one, 0), litLight(o, one, white)]) assert.deepEqual(sees(b), sees(one), `${where}: it stays where it is`);
    }
    for (const b of [dimLight(o, ours, 0), litLight(o, ours, white), ...(plan.lamp ? [pack(o, { Dimmer: 1 })] : [])]) m.slots.forEach((s, i) => { if (s && Object.hasOwn(moved, s.channelKey)) assert.equal(b[i], ours[i], where); });
  });
  assert.deepEqual([modes, pans, tilts], [211, 207, 208]);
});
test('the whole library: used it shines, at 0 it is dark, and a head does not move for it', async () => {
  const { signal: S } = await show(); let lit = 0, never: string[] = [];
  each((p, m, o, where) => {
    const plan = lightPlan(p, m), names = plan.pins.map(x => x.name);
    assert.equal(new Set(names).size, names.length, where);
    for (const x of plan.pins) { assert.ok(x.about && x.about.length <= 125 && /[.]$/.test(x.about), `${where} ${x.name}`); assert.ok(x.kind !== 'choice' || x.choices!.includes(x.value as string), `${where} ${x.name}`); assert.doesNotMatch(x.name, /[/\n]|^\s|\s$/); }
    const rest = pack(o); assert.equal(rest.length, m.footprint, where);
    if (!plan.lamp) return;
    assert.equal(lightLooks(o, rest)[0]!.level, 0, where);
    const move = { ...(names.includes('Pan') && { Pan: 0.8 }), ...(names.includes('Tilt') && { Tilt: 0.7 }) }, r = packLight(o, { Dimmer: 1, ...move }, new Set(['Dimmer', ...Object.keys(move)])), full = lightLooks(o, r.bytes)[0]!;
    if (r.closed) never.push(where); else { lit++; assert.ok(full.level > 0.5, `${where} ${full.level}`); }
    // Show reads those bytes as light, and the dark ones as dark.
    const dmx = (b: number[]) => { const v: Record<string, number> = {}; for (const c of p.channels) { const s = m.slots.flatMap((x, i) => (x?.channelKey === c.key ? [[x.byte, i] as const] : [])); if (s.length) v[c.key] = s.reduce((a, [y, i]) => a + b[i]! * 256 ** (s.length - 1 - y), 0) / (256 ** s.length - 1); } return v; };
    const seen = S.resolveFixture({ id: '', profileMode: m.key, dmx: dmx(r.bytes) }, p); if (!r.closed && !p.channels.some(c => c.role === 'colorTemp')) assert.ok(seen.intensity > 0 && Math.max(seen.r, seen.g, seen.b) > 0, where);
    const night = dimLight(o, r.bytes, 0), off = S.resolveFixture({ id: '', profileMode: m.key, dmx: dmx(night) }, p); assert.equal(lightLooks(o, night)[0]!.level, 0, where);
    assert.ok(off.intensity * Math.max(off.r, off.g, off.b) < 0.05 || plan.wheel && plan.shut.has(plan.wheel.key) || plan.dims.some(d => d.off > 0 || d.from > 0), where);
    assert.deepEqual([off.pan, off.tilt], [seen.pan, seen.tilt], where);
    assert.deepEqual(dimLight(o, r.bytes, 1), r.bytes, where);
    const half = lightLooks(o, dimLight(o, r.bytes, 0.5))[0]!.level; if (!r.closed && (plan.dims.length || plan.emit.length)) assert.ok((plan.dims.length ? half < full.level : half <= full.level) && half > 0, `${where} half: ${half}`);
  });
  assert.ok(lit > 1300, `${lit}`); assert.ok(never.length < 60, `${never.length}: ${never.slice(0, 5).join()}`);
});

const rgbw = PLAIN_LIGHTS.find(p => p.id === 'plain/rgbw')!, dimrgb = PLAIN_LIGHTS.find(p => p.id === 'plain/dimmer-rgb')!, dimmer = PLAIN_LIGHTS[0]!, white = { r: 1, g: 1, b: 1 }, red = { r: 1, g: 0, b: 0 };
test('Dimmer and Colour: each alone lights the lamp, together they multiply, nothing is dark', () => {
  const o = light(dimrgb);
  assert.deepEqual(pack(o), [0, 0, 0, 0]);
  assert.deepEqual(pack(o, { Dimmer: 0.5 }), [128, 255, 255, 255]);
  assert.deepEqual(pack(o, { Colour: { r: 0.5, g: 0, b: 0 } }), [128, 255, 0, 0]);
  assert.deepEqual(pack(o, { Colour: { r: 0.5, g: 0, b: 0 }, Dimmer: 0.5 }), [64, 255, 0, 0]);
  assert.deepEqual(pack(light(PLAIN_LIGHTS[1]!), { Colour: { r: 0.5, g: 0, b: 0 }, Dimmer: 0.5 }), [64, 0, 0]);
  assert.deepEqual(pack(light(dimmer), { Dimmer: 1 }), [255]);
  // Nothing arrives on a wire: dark, never full.
  for (const v of [null, undefined]) { assert.deepEqual(pack(o, { Dimmer: v }).at(0), 0); assert.deepEqual(pack(o, { Colour: v }).at(0), 0); }
});
test('Colour reads as white where Dimmer alone makes white, and nothing is lit by reading so', () => {
  assert.deepEqual(LIBRARY[LIGHT]!.in.find(p => p.name === 'Colour')!.value, white); let n = 0;
  each((p, m, o, where) => {
    const pin = lightPlan(p, m).pins.find(x => x.name === 'Colour'); if (!pin) return; n++; assert.deepEqual(pin.value, white, where);
    if (lightPlan(p, m).lamp) assert.equal(lightLooks(o, pack(o))[0]!.level, 0, `${where}: dark at rest`); assert.deepEqual(packLight(o, { Dimmer: 0, Colour: pin.value }, new Set()).bytes, pack(o), where);
    assert.deepEqual(packLight(o, { Dimmer: 1, Colour: pin.value }, new Set(['Dimmer'])).bytes, pack(o, { Dimmer: 1 }), where);
  });
  assert.ok(n > 300, String(n)); for (const p of PLAIN_LIGHTS) assert.ok(pack(light(p)).every(b => b === 0), p.id);
});
test('one LED alone, beside the colour', () => {
  assert.deepEqual(pack(light(rgbw), { White: 0.5 }), [0, 0, 0, 128]);
  assert.deepEqual(pack(light(rgbw), { White: 1, Dimmer: 0.5 }), [0, 0, 0, 128]);
  assert.deepEqual(pack(light(rgbw), { White: 1, Colour: { r: 0, g: 0, b: 0 } }), [0, 0, 0, 255]);
  assert.deepEqual(pack(light(rgbw), { White: 0.5, Colour: red }), [255, 0, 0, 128]);
});
test('several equal lights: one value for all, a list gives each its own and begins again', () => {
  const o = light(dimmer, 'all', { count: 5 });
  assert.deepEqual(pack(o, { Dimmer: 1 }), [255, 255, 255, 255, 255]);
  assert.deepEqual(pack(o, { Dimmer: [0, 1] }), [0, 255, 0, 255, 0]);
  assert.deepEqual(pack(o, { Dimmer: [] }), [0, 0, 0, 0, 0]);
  assert.deepEqual(litLight(o, pack(o), white, 2), [0, 0, 255, 0, 0]);
});
test('what is no number does no harm', () => {
  const o = light(of('martin/mac-250-krypton'));
  const rest = pack(o), r = packLight(o, { Dimmer: NaN, Pan: Infinity, Tilt: 'up', Colour: 'red', Gobo: 'nothing of that name', Zoom: {} }, new Set(['Dimmer', 'Pan', 'Tilt', 'Colour', 'Gobo', 'Zoom']));
  assert.equal(lightLooks(o, r.bytes)[0]!.level, 0); assert.ok(r.bytes.every(b => Number.isInteger(b) && b >= 0 && b <= 255)); assert.ok(r.wrong.includes('Tilt') && r.wrong.includes('Colour'));
  const pan = lightPins(LIBRARY[LIGHT]!, { l: o }, { Output: 'l' }).in.find(p => p.name === 'Pan')!; assert.ok(pan.unit === 'degrees' && pan.max! > 360); assert.equal(rest.length, o.profile.modes[0]!.footprint);
  assert.equal(pack({ ...o, mode: 'gone' }, { Dimmer: 1 }).length, 0);
});
test('a head looks straight ahead in the middle of its range, whatever number that is', () => {
  const o = light(of('martin/mac-aura')), turn = (Pan: number, Tilt: number) => { const l = lightLooks(o, pack(o, { Dimmer: 1, Pan, Tilt }))[0]!; return [l.pan, l.tilt, l.panTurn, l.tiltTurn].map(v => Math.round(v!)); };
  assert.deepEqual(turn(270, 116), [270, 116, 0, 0]); assert.deepEqual(turn(360, 206), [360, 206, 90, 90]);
});
test('a colour wheel: white is its place without a filter, and alone it stands where it rests', () => {
  const o = light(of('abstract/twister-4')), w = lightPlan(o.profile, o.profile.modes[0]!).wheel!, byte = (b: number[]) => b[o.profile.modes[0]!.slots.findIndex(s => s?.channelKey === w.key)]!;
  assert.deepEqual([pack(o), pack(o, { Dimmer: 1 }), pack(o, { Colour: white }), pack(o, { Colour: red })].map(byte).map(b => [[0, 9], [10, 25], [26, 42]].findIndex(([a, z]) => b >= a! && b <= z!)), [0, 1, 1, 2]);
});
test('a shutter that only knows closed and flashing is never opened by itself', () => {
  let n = 0;
  each((p, m, o, where) => { const plan = lightPlan(p, m), open = [...plan.open].filter(([, v]) => v === null); if (!open.length || !plan.lamp) return; n++; const r = packLight(o, { Dimmer: 1 }, new Set(['Dimmer'])); assert.ok(r.closed, where); if (plan.flash) assert.equal(packLight(o, { Dimmer: 1, Strobe: 0.5 }, new Set(['Dimmer', 'Strobe'])).closed, false, where); });
  assert.ok(n > 5, `${n}`);
});
test('a fade never walks through the settings of a machine: a CO2 jet on test is not armed on its way to dark', () => {
  const o = light(of('magicfx/psyco2jet')), mode = o.profile.modes.find(m => m.slots.some(s => s?.channelKey === o.profile.channels.find(c => c.label === 'Safety')!.key))!, on = { ...o, mode: mode.key }, at = mode.slots.findIndex(s => s?.channelKey === o.profile.channels.find(c => c.label === 'Safety')!.key);
  const test = pack(on, { Safety: 'Device test mode (CO₂ output is disabled)' }); assert.ok(test[at]! >= 156);
  for (let k = 0.99; k > 0; k -= 0.01) assert.equal(dimLight(on, test, k)[at], test[at], `${k}`); assert.equal(dimLight(on, test, 0)[at], 0);
  // All of the library: on the way down a channel with settings stands on the one that was chosen, or on what is dark.
  each((p, m, l, where) => { const plan = lightPlan(p, m); for (const [name, d] of plan.drives) { if (!d.bands || plan.wakes.has(name) || d.keys.some(c => ['shutter', 'strobe'].includes(c.role))) continue; const all = pack(l, { ...(plan.lamp && { Dimmer: 1 }), [name]: [...d.bands.keys()].at(-1)! }), half = dimLight(l, all, 0.5); m.slots.forEach((s, i) => { if (s && d.keys.some(c => c.key === s.channelKey)) assert.equal(half[i], all[i], `${where} ${name}`); }); } });
});
test('Strobe reaches the wide part of the flashing, not the first narrow one, nor the one that says there is none', () => {
  const flash = (id: string) => { const o = light(of(id)); return o.profile.modes.map(m => lightPlan(o.profile, m).flash).filter(Boolean).map(f => [f!.from, f!.to].map(v => Math.round(v * 255))); };
  assert.deepEqual(flash('blizzard/hotbox-rgbw')[0], [15, 255]); assert.deepEqual(flash('american-dj/quad-phase-hp')[0], [1, 255]); assert.deepEqual(flash('martin/mac-250-krypton')[0]!.length, 2);
});
test('a damaged project with the largest rows does not stop the app', () => {
  const o = light(plainProfile(512), 'all', { count: 512 }), bytes = pack(o), t = cpu(); for (let i = 0; i < 5; i++) dimLight(o, bytes, 0.5);
  // 0.15 s; it was 2 s and more. Wide enough for a busy PC.
  assert.ok(cpu() - t < 1200);
});
test('a device that nobody described: its channels are its inputs, and a dark room turns them down', () => {
  const o = light(plainProfile(3, ['Fan', '', 'Fan']), 'all'), pins = lightPins(LIBRARY[LIGHT]!, { l: o }, { Output: 'l' }).in;
  assert.deepEqual(pins.map(p => [p.name, p.optional]), [['Fan', undefined], ['Channel 2', undefined], ['Fan 2', undefined]]);
  assert.deepEqual(pack(o, { Fan: 1, 'Channel 2': 0.5 }), [255, 128, 0]); assert.deepEqual(dimLight(o, [255, 128, 0], 0), [0, 0, 0]);
  assert.deepEqual(lightPins(LIBRARY[LIGHT]!, {}, { Output: 'l' }).in.map(p => p.name), ['Dimmer', 'Colour']);
});
