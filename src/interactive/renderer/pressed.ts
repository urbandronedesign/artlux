// The fingers on the screens of the room, and the drawings they press. Worked out from the room of each image, so a kept visit presses the same things again.
import { wayOn, waysTo } from '@artlux/ix-room/touch';
import type { Id, Layer, PlayIn, PlayOut, Project, RunId, ScreenFinger } from '@artlux/ix-contracts';
import type { StudioSide } from './studio.ts';
import type { Fingers } from '../main/touch.ts';

// ── what main says ──
const hearing = new Map<number, (f: Fingers) => void>();
let heard = false;
/** Of the project `session`. Gives back how to stop hearing. */
export function onFingers(session: number, f: (f: Fingers) => void): () => void {
  if (!heard) { heard = true; window.ix.onFingers(n => hearing.get(n.session)?.({ points: n.points, ups: n.ups })); }
  hearing.set(session, f); return () => { if (hearing.get(session) === f) hearing.delete(session); };
}

// ── what they press ──
interface Held { at: ScreenFinger; /** Every drawing that lay under it when it came down; which of them took it the page of the drawings knows. */ on: { run: RunId; node: Id }[] }
export function createPressed(studio: Pick<StudioSide, 'press'>) {
  const down = new Map<number, Held>();
  return {
    /** After each image: `out` is what the visitors see at that moment. */
    image(p: Project, out: PlayOut, screens: PlayIn['screens']): void {
      if (!down.size && !screens?.points.length) return;
      const now = new Map((screens?.points ?? []).map(f => [f.id, f])), of = (f: ScreenFinger) => {
        const o = Object.hasOwn(p.room.outputs, f.output) ? p.room.outputs[f.output] : undefined; if (o?.kind !== 'screen') return null;
        return { size: o.picture ?? o, layers: (f.input === undefined ? out.room.screens[f.output] : out.room.pieces?.[f.output]?.[f.input]) ?? [] as Layer[] };
      };
      const send = (id: number, h: Held, kind: 'move' | 'up' | 'cancel') => { if (!h.on.length) return; const s = of(h.at); studio.press(id, kind, h.on.flatMap(x => { const at = s && wayOn(s.layers, h.at, s.size, x.run, x.node); return at ? [{ ...x, at }] : []; })); };
      for (const [id, h] of down) if (!now.has(id)) { down.delete(id); send(id, h, screens?.ups.includes(id) ? 'up' : 'cancel'); }
      for (const [id, f] of now) {
        const h = down.get(id);
        if (h) { if (h.at.x !== f.x || h.at.y !== f.y) { h.at = f; send(id, h, 'move'); } continue; }
        const s = of(f), ways = s ? waysTo(s.layers, f, s.size) : []; down.set(id, { at: f, on: studio.press(id, 'down', ways) ? ways.map(({ run, node }) => ({ run, node })) : [] });
      }
    },
  };
}
