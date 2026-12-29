// PdSound: what a patch of Pure Data should do in this image. The sound is made by another program (native/pd-sound); the window tells it (src/interactive/renderer/patches.ts).
import { patchOf, PD_SOUND, readPatch } from '@artlux/ix-contracts';
import type { NodeDef, Patching } from '@artlux/ix-contracts';
import { own } from './convert.ts';

const num = (v: unknown, or = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : or), up = (v: number): number => Math.min(1, Math.max(0, v));
const patch: Pick<NodeDef<Patching | undefined>, 'live' | 'update'> = {
  live: true,
  update(ctx, i, m) {
    const code = patchOf(ctx.set.Patch), r = readPatch(code), on = i.Enabled !== false && !r.wrong, other = m !== undefined && m.code !== code, began = on && (other || !(m && (m.on || m.fade > 0))), dt = ctx.dt / 1000;
    const rise = num(i['Fade In']), fall = num(i['Fade Out']), was = began ? 0 : m?.fade ?? 0, fade = on ? (rise > 0 ? up(was + dt / rise) : 1) : fall > 0 ? up(was - dt / fall) : 0;
    const pins: Record<string, number> = {}, hits: Record<string, number> = began ? {} : { ...m?.hits };
    for (const { pin, to, angle } of r.pins) if (angle) { const v = i[pin.name]; pins[to] = typeof v === 'number' && Number.isFinite(v) ? ((v % 360) + 360) % 360 : -1; } else if (pin.kind === 'event') { const n = ctx.events.filter(e => e.pin === pin.name).length; if (n) hits[to] = (hits[to] ?? 0) + n; } else pins[to] = Math.min(pin.max ?? Infinity, Math.max(pin.min ?? -Infinity, num(i[pin.name], num(pin.value))));
    const around = typeof i.Around === 'number' && Number.isFinite(i.Around) ? i.Around : null, problem = !code.trim() ? undefined : r.wrong ? `cannot be played: ${r.wrong}` : own(ctx.av?.patches, '') ?? own(ctx.av?.patches, code);
    return {
      out: { Playing: on && !problem },
      memory: { is: 'patch', n: (m?.n ?? 0) + (began ? 1 : 0), code: r.wrong ? '' : code, channels: r.channels, on, fade, fadeOut: fall * 1000, volume: up(num(i.Volume, 1)), pan: Math.min(1, Math.max(-1, num(i.Pan))), around, pins, hits },
      ...(problem && { problem }),
    };
  },
};
export const PD_CODE: Record<string, Pick<NodeDef<any>, 'live' | 'update'>> = { [PD_SOUND]: patch };
