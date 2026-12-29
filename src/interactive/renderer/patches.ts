// The patches of Pure Data of one visit: what has changed since the last image goes to main, and from there to the program that plays them (main/pd-sound.ts). No sound is made in this window.
import type { Patching } from '@artlux/ix-contracts';
import type { PatchOrder } from '../preload/bridge.ts';

const AIR = 0.6; let count = 0, wrong: Readonly<Record<string, string>> = {};
/** By the text of the patch, '' for all. */
export const patchFaults = () => wrong;
window.ix.onPatches(w => { wrong = w; });

export function createPatches() {
  const me = ++count, live = new Map<string, { n: number; code: string; said: string; pins: Record<string, number>; hits: Record<string, number>; fadeOut: number; fade: number }>(); const seen = new Map<string, number>(); let air = false, over = false;
  const id = (key: string, n: number) => `${me} ${key} ${n}`;
  return {
    /** With each image. `loud`: its pictures are in the room, and time goes on at its usual speed. */
    play(now: ReadonlyMap<string, Patching>, loud: boolean) {
      if (over || !now.size && !live.size) return; const all: PatchOrder[] = [];
      if (loud !== air) { air = loud; if (!loud) for (const [k, s] of live) all.push({ do: 'stop', id: id(k, s.n), fade: AIR }); if (!loud) live.clear(); }
      for (const [k, s] of live) { const m = now.get(k); if (!m || m.n !== s.n || m.code !== s.code) { all.push({ do: 'stop', id: id(k, s.n), fade: Math.max(0.02, s.fadeOut / 1000 * s.fade) }); live.delete(k); } }
      if (loud) for (const [k, m] of now) {
        if (!m.code) continue; const had = live.get(k), s = had ?? { n: m.n, code: m.code, said: '', pins: {}, hits: seen.get(k) === m.n ? m.hits : {}, fadeOut: 0, fade: 0 }; s.fadeOut = m.fadeOut; s.fade = m.fade;
        const how = { volume: Math.round(m.volume * m.fade * 1e4) / 1e4, pan: m.pan, around: m.around }, said = JSON.stringify(how), pins = Object.fromEntries(Object.entries(m.pins).filter(([p, v]) => s.pins[p] !== v));
        if (!had || said !== s.said || Object.keys(pins).length) all.push({ do: 'play', id: id(k, m.n), ...(!had && { code: m.code, channels: m.channels }), ...how, pins });
        // The same event twice between two images is heard once.
        for (const [p, n] of Object.entries(m.hits)) if ((s.hits[p] ?? 0) !== n) all.push({ do: 'hit', id: id(k, m.n), pin: p });
        s.said = said; s.pins = m.pins; s.hits = m.hits; live.set(k, s); seen.set(k, m.n);
      }
      if (all.length) window.ix.patches(all);
    },
    get playing() { return [...live.keys()]; },
    stop(fade = 0.6) { if (over) return; over = true; if (live.size) window.ix.patches([...live].map(([k, s]) => ({ do: 'stop', id: id(k, s.n), fade }))); live.clear(); },
  };
}
export type Patches = ReturnType<typeof createPatches>;
