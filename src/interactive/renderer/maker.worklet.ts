// In the thread of the sound card: the samples of one sound that is computed (ix-graph/make-sound.ts). A busy window does not make it stutter.
import { createMaker } from '@artlux/ix-graph/make-sound';
import type { Maker } from '@artlux/ix-graph/make-sound';
import type { MadeKind } from '@artlux/ix-contracts';

/** Not in the types of a page. */
declare const sampleRate: number;
declare class AudioWorkletProcessor { readonly port: MessagePort; constructor(o?: unknown) }
declare function registerProcessor(name: string, of: new (o: { processorOptions: { kind: MadeKind; seed: number } }) => AudioWorkletProcessor): void;

const NAMES = [...'abcdefgh'], WIDE = 3.4e38;
registerProcessor('artlux-maker', class extends AudioWorkletProcessor {
  static get parameterDescriptors() { return NAMES.map(name => ({ name, defaultValue: 0, minValue: -WIDE, maxValue: WIDE, automationRate: 'k-rate' })); }
  make: Maker; p = new Float64Array(NAMES.length); over = false;
  constructor(o: { processorOptions: { kind: MadeKind; seed: number } }) { super(o); this.make = createMaker(o.processorOptions.kind, sampleRate, o.processorOptions.seed); this.port.onmessage = () => { this.over = true; }; }
  process(_: unknown, [out]: [Float32Array[]], now: Record<string, Float32Array>): boolean {
    // Without this answer it would be computed for ever, also when nobody has it any more.
    if (this.over || !out[0]) return false;
    for (let i = 0; i < NAMES.length; i++) this.p[i] = now[NAMES[i]!]![0]!;
    this.make.render(out[0], out[1] ?? out[0], this.p); return true;
  }
});
