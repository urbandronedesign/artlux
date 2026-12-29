// AudioPlayer, VideoIn and AudioIn. No device and no sound card here: these say what should sound and which devices are wanted, and the window that runs the visit does it.
import { AUDIO_IN, AUDIO_PLAYER, LEVEL_HZ, MAX_VOICES, VIDEO_IN } from '@artlux/ix-contracts';
import type { AvFacts, DeviceIs, Filming, FrameState, Listening, Making, MicFact, NodeDef, Patching, Playing, SoundFact, Value, Voice } from '@artlux/ix-contracts';
import { own } from './convert.ts';

type Code<M> = Pick<NodeDef<M>, 'create' | 'update' | 'live'>;
type Values = Record<string, Value>;
const num = (v: Value | undefined): number => v as number, up = (v: number): number => Math.min(1, Math.max(0, v));
const base = (file: string): string => file.slice(file.lastIndexOf('/') + 1);

/** How loud a voice is beside Volume, by its two fades. */
export const fadeOf = (v: Voice, p: Pick<Playing, 'fadeIn' | 'fadeOut'>): number => (p.fadeIn > 0 ? Math.min(1, v.age / p.fadeIn) : 1) * (v.gone === undefined ? 1 : p.fadeOut > 0 ? Math.max(0, 1 - v.gone / p.fadeOut) : 0);

/** What the window knows of a sound, or of the sound of a film. */
export const soundOf = (av: AvFacts | undefined, file: string): SoundFact | undefined => own(av?.sounds, file.toLowerCase());
export const levelAt = (f: SoundFact | undefined, ms: number): number => { const l = f?.level; return l ? l[Math.min(l.length - 1, Math.floor(ms / 1000 * LEVEL_HZ))] ?? 0 : 0; };

const player: Code<Playing | undefined> = {
  live: true,
  update(ctx, i, m) {
    const file = typeof ctx.set.File === 'string' ? ctx.set.File : '', loop = ctx.set.Loop === true, over = ctx.set.Again === 'Over it', on = i.Enabled !== false, wired = ctx.wired('Play');
    const fact: SoundFact | undefined = file ? soundOf(ctx.av, file) : undefined, ms = fact?.ms ?? 0;
    const p: Playing = { is: 'sound', next: m?.next ?? 0, voices: [], begun: m?.begun ?? false, volume: num(i.Volume), pan: num(i.Pan), speed: num(i.Speed), loop, start: num(i.Start) * 1000, fadeIn: num(i['Fade In']) * 1000, fadeOut: num(i['Fade Out']) * 1000 };
    // A Start behind the end would never sound: it begins at the end of what is there, and that is over at once.
    const from = ms > 0 ? Math.min(p.start, loop && p.start >= ms ? 0 : ms) : p.start, fire: { pin: string; t?: number }[] = [];
    const go = (v: Voice, by: number, end: number): Voice | null => {
      const x = { ...v, pos: v.pos + by * (m ? (m.speed + p.speed) / 2 : p.speed), age: v.age + by, ...(v.gone !== undefined && { gone: v.gone + by }) };
      if (x.gone !== undefined && x.gone >= p.fadeOut) return null;
      if (v.file !== file || !(ms > 0) || x.pos < ms) return x;
      if (loop) { const span = ms - from; return { ...x, pos: from + (x.pos - from) % span }; }
      if (x.gone === undefined) fire.push({ pin: 'Finished', t: end - (x.pos - ms) / p.speed });
      return null;
    };
    /** Each voice up to the time `to`; `was`: until when it was counted already. */
    let voices = m?.voices ?? [], was = ctx.t - ctx.dt;
    const until = (to: number) => { const by = Math.max(0, to - was); if (by > 0) { voices = voices.flatMap(v => go(v, by, to) ?? []); was = to; } };
    const end = () => { voices = voices.map(v => (v.gone === undefined ? { ...v, gone: 0 } : v)).filter(() => p.fadeOut > 0); };
    const begin = (t: number) => {
      if (!file || !on) return;
      if (fact?.wrong) { fire.push({ pin: 'Finished', t }); return; }   // or a piece that waits for the end of a sound would wait for ever
      if (!over) voices = voices.filter(v => v.gone !== undefined);
      voices = [...voices, { n: p.next++, file, pos: from, age: 0 }].slice(-MAX_VOICES);
    };
    if (!wired && on && !p.begun) { p.begun = true; begin(was); }
    // Another file was chosen: the old one fades out, and what began by itself begins with the new one.
    if (voices.some(v => v.gone === undefined && v.file !== file)) { end(); if (!wired) begin(was); }
    for (const e of ctx.events) { until(e.t); if (e.pin === 'Play') begin(e.t); else if (e.pin === 'Stop') end(); }
    if (!on) { p.begun = false; end(); }
    until(ctx.t);
    p.voices = voices;
    const last = voices.findLast(v => v.gone === undefined) ?? voices.at(-1);
    const level = (v: Voice): number => levelAt(soundOf(ctx.av, v.file), v.pos) * p.volume * fadeOf(v, p);
    return {
      out: { Playing: voices.some(v => v.gone === undefined), Position: (last?.pos ?? 0) / 1000, Duration: ms / 1000, Level: up(voices.reduce((a, v) => Math.max(a, level(v)), 0)) },
      memory: p, fire, ...(fact?.wrong && { problem: `"${base(file)}" ${fact.wrong}` }),
    };
  },
};

/** What the author reads on the node. `what`: camera or microphone. */
export function deviceSays(is: DeviceIs | undefined, what: 'camera' | 'microphone', name: string): string | undefined {
  const it = name ? `the ${what} "${name}"` : `a ${what}`;
  switch (is) {
    case 'missing': return name ? `${it} is not on this PC: plug it in, or choose another one` : `this PC has no ${what}`;
    case 'gone': return `${it} was pulled out: it goes on by itself when it is back`;
    case 'busy': return `${it} cannot be opened, perhaps because another program has it: it is tried again by itself`;
    case 'refused': return `the system does not let this app use ${name ? it : `the ${what}`}: allow it in the privacy settings of this PC, then switch the node off and on`;
    case 'broken': return `${it} gives nothing: it is tried again by itself`;
    default: return undefined;
  }
}

const camera: Code<Filming> = {
  live: true,
  update(ctx, i) {
    const on = i.Enabled !== false, name = String(ctx.set.Camera ?? '').trim(), width = Math.round(num(ctx.set.Width)), height = Math.round(num(ctx.set.Height)), f = on ? own(ctx.av?.cameras, name) : undefined, problem = deviceSays(f?.is, 'camera', name);
    return {
      out: { Picture: on ? { kind: 'scene', run: ctx.run, node: ctx.node, width, height } : null, Size: { x: f?.width ?? 0, y: f?.height ?? 0 }, Running: f?.is === 'running' },
      memory: { is: 'camera', on, name, width, height }, ...(problem && { problem }),
    };
  },
};

/** Up at once, or a clap would come late; down as slowly as Smooth says. The same at every frame rate. */
const RISE_S = 0.02;
const soft = (was: number, to: number, dt: number, smooth: number): number => { const s = to > was ? Math.min(RISE_S, smooth) : smooth; return s > 0 ? to + (was - to) * Math.exp(-dt / 1000 / s) : to; };
const hears: Code<Listening | undefined> = {
  live: true,
  update(ctx, i, m) {
    const on = i.Enabled !== false, name = String(ctx.set.Microphone ?? '').trim(), f: MicFact | undefined = on ? own(ctx.av?.mics, name) : undefined, problem = deviceSays(f?.is, 'microphone', name), good = f?.is === 'running' ? f : undefined;
    const to = [good?.level ?? 0, good?.bass ?? 0, good?.middle ?? 0, good?.treble ?? 0], now = to.map((v, k) => { const x = soft(m?.now[k] ?? 0, up(v * num(i.Gain)), ctx.dt, num(i.Smooth)); return x < 1e-4 ? 0 : x; }) as Listening['now'];
    return { out: { Level: now[0], Bass: now[1], Middle: now[2], Treble: now[3], Running: !!good }, memory: { is: 'mic', on, name, now }, ...(problem && { problem }) };
  },
};

export const AV_CODE: Record<string, Code<any>> = { [AUDIO_PLAYER]: player, [VIDEO_IN]: camera, [AUDIO_IN]: hears };

/** What the nodes of the living runs want now, by `<run>/<node>`: what sounds, and which devices are open. `values` and `memory` of one image: a node that was deleted is still remembered, but has no values. */
export function wantsOf(values: Record<string, Values>, memory: FrameState['memory']): { sounds: Map<string, Playing>; cameras: Map<string, Filming>; mics: Map<string, Listening>; made: Map<string, Making>; patches: Map<string, Patching> } {
  const all = { sounds: new Map<string, Playing>(), cameras: new Map<string, Filming>(), mics: new Map<string, Listening>(), made: new Map<string, Making>(), patches: new Map<string, Patching>() };
  for (const key in memory) {
    const m = (memory[key] as { m?: unknown } | undefined)?.m as Playing | Filming | Listening | Making | Patching | undefined;
    if (typeof m !== 'object' || m === null || !('is' in m) || !Object.hasOwn(values, key)) continue;
    if (m.is === 'sound' && Array.isArray(m.voices)) all.sounds.set(key, m); else if (m.is === 'camera' && m.on) all.cameras.set(key, m); else if (m.is === 'mic' && m.on) all.mics.set(key, m); else if (m.is === 'made' && (m.on || m.fade > 0)) all.made.set(key, m); else if (m.is === 'patch' && (m.on || m.fade > 0)) all.patches.set(key, m);
  }
  return all;
}
