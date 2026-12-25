// Who gets a finger, in this order: a button or dial of a page, nobody in the band around a puck (also no button that a block has laid there), the scene (scene-contract.md §6).
// Who gets it keeps it until it lifts. The fingers are those of the recognition, never the pointers of the page: a foot of a puck would press buttons.
import type { Point, PuckPose, TableEvent } from '@artlux/ix-contracts';

/** Fingers that hold a puck touch the glass up to here, from its middle. As in ix-puck, which puts nothing there. */
export const BAND_MM = 55;
export type Finger = Extract<TableEvent, { kind: 'finger' }>;
export type Owner = 'page' | 'band' | 'scene';

export interface PageFinger { phase: Finger['phase']; id: number; at: Point }
/** `page`: hands the finger to what stands there, or says that nothing does. `held`: in the band of a puck, where a hand that puts it down is no press. */
export function createFingers(page: { down: (f: Finger, held: boolean) => boolean; rest: (f: Finger) => void }) {
  const owner = new Map<number, Owner>();
  return {
    /** Gives back what the scene gets. `told`: who has each finger that came down. */
    sort(events: readonly TableEvent[], pucks: readonly PuckPose[], told: (f: Finger, o: Owner) => void): Finger[] {
      const scene: Finger[] = [];
      for (const e of events) {
        if (e.kind !== 'finger') continue;
        if (e.phase === 'down') {
          // Its end was lost on the way.
          const old = owner.get(e.id);
          if (old === 'page') page.rest({ ...e, phase: 'cancel' }); else if (old === 'scene') scene.push({ ...e, phase: 'cancel' });
          const held = pucks.some(p => Math.hypot(p.at.x - e.at.x, p.at.y - e.at.y) < BAND_MM), o: Owner = page.down(e, held) ? 'page' : held ? 'band' : 'scene';
          owner.set(e.id, o); told(e, o);
          if (o === 'scene') scene.push(e);
          continue;
        }
        const o = owner.get(e.id);
        if (e.phase !== 'move') owner.delete(e.id);
        if (o === 'page') page.rest(e); else if (o === 'scene') scene.push(e);
      }
      return scene;
    },
  };
}

/** Two images become one. Nothing is lost but the middle of a movement: where a finger was between its two last places. */
export function joinTouches(a: readonly TableEvent[], b: readonly TableEvent[]): TableEvent[] {
  const out: TableEvent[] = [];
  for (const e of [...a, ...b]) {
    if (e.kind === 'finger' && e.phase === 'move') { const k = out.findLastIndex(x => x.kind === 'finger' && x.id === e.id), was = out[k]; if (was?.kind === 'finger' && was.phase === 'move') { out[k] = e; continue; } }
    out.push(e);
  }
  return out;
}

/** Without the fingers that came and went while nobody drew: their tap is over, and on a hidden table they would pile up. An end of one that is known stays. */
export function withoutPast(all: readonly TableEvent[]): TableEvent[] {
  const out: TableEvent[] = [];
  for (const e of all) {
    const from = e.kind === 'finger' && (e.phase === 'up' || e.phase === 'cancel') ? out.findIndex(x => x.kind === 'finger' && x.id === e.id && x.phase === 'down') : -1;
    if (from < 0) out.push(e); else for (let k = out.length - 1; k >= from; k--) { const x = out[k]!; if (x.kind === 'finger' && e.kind === 'finger' && x.id === e.id) out.splice(k, 1); }
  }
  return out;
}
