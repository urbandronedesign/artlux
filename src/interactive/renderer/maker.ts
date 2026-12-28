// The sounds that are computed, of one visit, in the mixer of the app (sound.ts). The graph decides (ix-graph/sound-fx.ts): this gives its numbers to the thread of the sound card, and sees to it that nothing clicks.
import type { Making } from '@artlux/ix-contracts';
import module from './maker.worklet.ts?worker&url';
import { createLine } from './sound.ts';
import type { Mixer } from './sound.ts';

/** s. `NEXT`: from one image to the next one, so that a volume goes in a line and not in steps. */
const NEXT = 0.03, DOWN = 0.02, AIR = 0.6, NAMES = [...'abcdefgh'], WRONG = 'cannot be heard: the sound of this PC does not let the app compute one';
interface Sounding { m: Making; node: AudioWorkletNode; gain: GainNode; pan: StereoPannerNode; line: ReturnType<typeof createLine>; to: number; was: number[]; off: boolean }
/** Once for each sound card. */
const loaded = new WeakMap<BaseAudioContext, Promise<void>>();

export function createMakers(mixer: Mixer, told: () => void = () => {}) {
  const { ctx } = mixer, bus = ctx.createGain(), whole = createLine(bus.gain, 1, ctx.currentTime), live = new Map<string, Sounding>(), ending = new Set<Sounding>();
  let is: 'reading' | 'ready' | 'broken' = 'reading', air = 1, stopped = false;
  const broken = (e: unknown) => { if (is === 'broken') return; is = 'broken'; console.error('[sound]', e); told(); };
  if (!loaded.has(ctx)) loaded.set(ctx, ctx.audioWorklet.addModule(module));
  const ready = loaded.get(ctx)!.then(() => { if (is === 'reading') is = 'ready'; }, e => { loaded.delete(ctx); broken(e); });
  bus.connect(mixer.into);

  const drop = (s: Sounding) => { if (s.off) return; s.off = true; ending.delete(s); s.node.port.postMessage('end'); s.node.disconnect(); s.gain.disconnect(); s.pan.disconnect(); mixer.give(); };
  const away = (key: string, s: Sounding, seconds: number) => { live.delete(key); ending.add(s); const t = ctx.currentTime, d = Math.max(DOWN, seconds); s.line.go(t, [t + d, 0]); setTimeout(() => drop(s), (d + 0.1) * 1000); };
  function begin(key: string, m: Making): void {
    if (!mixer.take()) return;
    const gain = ctx.createGain(), pan = ctx.createStereoPanner(); let node: AudioWorkletNode;
    try { node = new AudioWorkletNode(ctx, 'artlux-maker', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2], processorOptions: { kind: m.kind, seed: m.seed }, parameterData: Object.fromEntries(m.p.map((v, i) => [NAMES[i]!, v])) }); } catch (e) { mixer.give(); broken(e); return; }
    pan.pan.value = m.pan; node.connect(gain); gain.connect(pan); pan.connect(bus);
    const s: Sounding = { m, node, gain, pan, line: createLine(gain.gain, 0, ctx.currentTime), to: 0, was: m.p, off: false }; node.onprocessorerror = e => { broken(e); drop(s); live.delete(key); }; live.set(key, s);
  }
  return {
    ready,
    /** In words, or null. */
    get wrong() { return is === 'broken' ? WRONG : null; },
    /** With each image. `onAir`: its pictures are in the room, and time goes on at its usual speed. */
    play(now: ReadonlyMap<string, Making>, onAir = true) {
      if (stopped) return;
      const t = ctx.currentTime; if (Number(onAir) !== air) { air = Number(onAir); whole.go(t, [t + (air ? DOWN : AIR), air]); }
      // Its block has ended, or it was switched off: what is left of its fade is done here.
      for (const [key, s] of [...live]) { const m = now.get(key); if (!m || m.n !== s.m.n || m.kind !== s.m.kind || m.seed !== s.m.seed) away(key, s, s.m.fadeOut / 1000 * s.m.fade); }
      if (is !== 'ready') return;
      for (const [key, m] of now) {
        if (!live.has(key)) begin(key, m);
        const s = live.get(key); if (!s) continue;
        m.p.forEach((v, i) => { if (v !== s.was[i]) s.node.parameters.get(NAMES[i]!)!.value = v; }); s.was = m.p;
        const to = m.volume * m.fade; if (to !== s.to) { s.to = to; s.line.go(t, [t + NEXT, to]); }
        if (m.pan !== s.m.pan) s.pan.pan.setTargetAtTime(m.pan, t, NEXT); s.m = m;
      }
    },
    /** For the tests and the numbers. */
    get sounding() { return live.size + ending.size; }, get playing() { return [...live.values()].map(s => ({ kind: s.m.kind, volume: s.to, p: s.was })); },
    stop(seconds = 0.2) { if (stopped) return; for (const [k, s] of [...live]) away(k, s, seconds); stopped = true; setTimeout(() => { for (const s of [...ending]) drop(s); bus.disconnect(); }, seconds * 1000 + 250); },
  };
}
export type Makers = ReturnType<typeof createMakers>;
