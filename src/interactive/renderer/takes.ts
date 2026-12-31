// The takes of the page *Sensor* and of the top bar: what the door says of them (renderer/hears.ts), and what is asked of the app (main/takes.ts).
import type { TakeSide, TakesNow } from '@artlux/ix-canvas';
import type { HearsTold } from '../preload/hears.ts';

type Status = Extract<HearsTold, { is: 'status' }>;
/** `status`: the last one of the door; `on`: called when another one comes. */
export function takeSide(n: number, status: () => Status | null, on: (f: () => void) => () => void): TakeSide {
  let of: Status | null = null, is: TakesNow = { rec: null, play: null, said: null };
  return {
    now() {
      const s = status();
      if (s !== of) {
        of = s;
        const t = s?.take, next: TakesNow = { rec: t?.rec ?? null, play: t?.play ? { ...t.play, at: s!.now.play ?? 0 } : null, said: t?.said ?? null };
        if (JSON.stringify(next) !== JSON.stringify(is)) is = next;
      }
      return is;
    },
    on,
    act: a => window.ix.take(n, a),
    bring: file => window.ix.takeBring(n, file),
  };
}
