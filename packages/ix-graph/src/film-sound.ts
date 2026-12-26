// What one hears of the films in the room: what each *Timeline* says, and the fade of each Automata around it. A picture that fades carries its film with it (fade.ts); its sound is heard in another place, so it is faded here, by the same clock.
// Pure: what was heard in the image before comes in, and what is heard now goes out. No sound card here.
import type { FilmSound, FrameState, Ms, RunId, Value, Visit } from '@artlux/ix-contracts';
import { own } from './convert.ts';
import { fadeNow } from './fade.ts';

export interface FilmVoice extends FilmSound {
  /** The runs it stands in, the innermost first, and the Automata that plays each: only so can one say later why it ended. */ around: readonly { run: RunId; by: string | null }[];
  /** Its block is over, and nobody computes it any more: it goes on, and falls silent in so many ms. Said once. */ ends?: Ms;
}
type Memory = FrameState['memory'];
const kept = (memory: Memory, key: string): unknown => (own(memory, key) as { m?: unknown } | undefined)?.m;

export function filmSoundsOf(visit: Visit, values: Record<string, Record<string, Value>>, memory: Memory, t: Ms, was: ReadonlyMap<string, FilmVoice>): Map<string, FilmVoice> {
  const all = new Map<string, FilmVoice>();
  for (const key in memory) {
    const m = kept(memory, key) as { sounds?: FilmSound[] } | undefined;
    // A node that was deleted is still remembered, but has no values.
    if (typeof m !== 'object' || m === null || !Array.isArray(m.sounds) || !Object.hasOwn(values, key)) continue;
    const around: { run: RunId; by: string | null }[] = []; let k = 1, left = 1;
    for (let r = visit.runs[Number(key.slice(0, key.indexOf('/')))]; r; r = r.parent === null ? undefined : visit.runs[r.parent]) {
      /* `<run>/<node>`, without the states. */ const by = r.by?.split('/', 2).join('/') ?? null, f = by === null ? null : fadeNow(kept(memory, by), t);
      around.push({ run: r.id, by });
      // Another block lies over it now, as the one of a state inside: it goes on unseen, and unheard.
      if (f) if (f.run === r.id) k *= f.is; else left = Math.min(left, 1 - f.is);
    }
    for (const s of m.sounds) all.set(s.id, { ...s, around, gain: left < 1 ? Math.min(was.get(s.id)?.gain ?? 0, s.gain * k * left) : s.gain * k });
  }
  for (const [id, v] of was) {
    if (all.has(id) || v.ends !== undefined || !v.playing || v.gain <= 0) continue;
    // Of all runs around it that are gone, the outermost is the one that was changed.
    const gone = v.around.findLast(a => !visit.runs[a.run]), f = gone?.by ? fadeNow(kept(memory, gone.by), t) : null;
    all.set(id, { ...v, ends: f?.left ?? 0 });
  }
  return all;
}
