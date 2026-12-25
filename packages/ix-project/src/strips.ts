// Where the LED strips land on the wire. count × 3 channels from universe/channel, 512 per universe, a light never cut in two.
import type { Output, Problem } from '@artlux/ix-contracts';
import { cmp, sorted } from './core.ts';

type Strip = Extract<Output, { kind: 'strip' }>;
const LIMITS = { artnet: [0, 32767], sacn: [1, 63999] } as const;
const whole = (v: number, min: number, max: number) => Number.isInteger(v) && v >= min && v <= max;

/** First and last channel taken, counted through all universes. */
function span(s: Strip): { from: number; to: number; last: number } {
  let universe = s.universe, channel = s.channel;
  let room = Math.floor((513 - channel) / 3);
  // Fewer than 3 channels left: the strip begins in the next universe.
  if (room === 0) { universe++; channel = 1; room = 170; }
  const rest = s.count - Math.min(room, s.count);
  const last = universe + Math.ceil(rest / 170);
  const end = rest === 0 ? channel + s.count * 3 - 1 : (rest - (last - universe - 1) * 170) * 3;
  // One run from start to end is exact: no other light fits in the 2 channels left at the end of a universe.
  return { from: universe * 512 + channel, to: last * 512 + end, last };
}

export function checkStrips(outputs: Record<string, Output>, report: (level: Problem['level'], text: string, where: { output: string }) => void): void {
  const placed: { id: string; name: string; wire: string; from: number; to: number }[] = [];
  for (const id of sorted(outputs)) {
    const s = outputs[id]!;
    if (s.kind !== 'strip') continue;
    const say = (level: Problem['level'], text: string) => report(level, text, { output: id });
    const q = `The strip "${s.name}"`;
    const limits = Object.hasOwn(LIMITS, s.protocol) ? LIMITS[s.protocol] : undefined;
    if (!limits) say('error', `${q}: the protocol must be artnet or sacn`);
    if (!['rgb', 'rbg', 'grb', 'gbr', 'brg', 'bgr'].includes(s.order)) say('error', `${q}: the order of the colours must be rgb, rbg, grb, gbr, brg or bgr`);
    if (!whole(s.count, 1, Number.MAX_SAFE_INTEGER)) say('error', `${q}: the number of lights must be a whole number above 0`);
    if (!whole(s.channel, 1, 512)) say('error', `${q}: the channel must be from 1 to 512`);
    if (limits && !whole(s.universe, limits[0], limits[1])) say('error', `${q}: universe ${s.universe} does not exist (${limits[0]} to ${limits[1]})`);
    if (!whole(s.count, 1, Number.MAX_SAFE_INTEGER) || !whole(s.channel, 1, 512) || !Number.isInteger(s.universe)) continue;
    const at = span(s);
    if (limits && whole(s.universe, limits[0], limits[1]) && at.last > limits[1]) say('error', `${q} goes on up to universe ${at.last}, which does not exist (${limits[0]} to ${limits[1]})`);
    placed.push({ id, name: s.name, wire: JSON.stringify([s.host, s.protocol]), from: at.from, to: at.to });
  }
  placed.sort((a, b) => cmp(a.wire, b.wire) || a.from - b.from);
  for (let i = 0; i < placed.length; i++) {
    const a = placed[i]!;
    for (let j = i + 1; j < placed.length && placed[j]!.wire === a.wire && placed[j]!.from <= a.to; j++) {
      const names = [a.name, placed[j]!.name].sort();
      report('error', `The strips "${names[0]}" and "${names[1]}" use the same channels`, { output: cmp(a.id, placed[j]!.id) > 0 ? a.id : placed[j]!.id });
    }
  }
}
