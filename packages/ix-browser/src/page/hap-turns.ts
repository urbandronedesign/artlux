// One bad HAP film ends the process that reads all of them (hap.worker.ts of the app). The page stays, and finds that film: after an end it asks for one thing at a time,
// so the next end names what it was busy with. Only the same image of the same film, twice, is blamed: the process may also be ended from outside, and then no film is at fault.
import type { HapAsk, HapSay } from '../hap.ts';
import type { Line } from './sources.ts';

type Ask = Exclude<HapAsk, { close: string }>;
/** One at a time gives about a tenth fewer images: after so many without an end it stops. What is suspected stays so. */
const GOOD = 500;
export const ENDS_READER = 'this film ends the part of the app that reads HAP films';
export function hapTurns(raw: Line): Line & { /** The process is gone: what is sent from now on goes to a new one. */ lost(): void } {
  const ears = new Map<string, (m: HapSay) => void>(), opens = new Map<string, Ask>(), out = new Map<string, Ask>(), wait = new Map<string, Ask>(), known = new Set<string>(); let careful = false, suspect = '', good = 0;
  const key = (film: string, i?: number) => `${film} ${i ?? 'open'}`, keyOf = (a: Ask) => key(a.film, 'i' in a ? a.i : undefined);
  const go = () => { for (const [k, a] of wait) { if (careful && out.size) return; wait.delete(k); out.set(k, a); raw.send(a); } };
  const forget = (film: string) => { opens.delete(film); for (const all of [out, wait]) for (const [k, a] of all) if (a.film === film) all.delete(k); };
  return {
    send(m) {
      const a = m as HapAsk;
      if ('close' in a) { forget(a.close); known.delete(a.close); raw.send(a); } else { if ('open' in a) opens.set(a.film, a); wait.set(keyOf(a), a); }
      go();
    },
    hear(film, f) {
      ears.set(film, f);
      const off = raw.hear(film, (m: HapSay) => {
        if (++good >= GOOD) careful = false;
        if ('why' in m) forget(film); else out.delete('i' in m ? key(film, m.i) : key(film));
        // A film that was open before: its player has all this, and would start over.
        const again = !('why' in m) && !('i' in m) && known.has(film);
        if (!again) { if (!('why' in m) && !('i' in m)) known.add(film); f(m); }
        go();
      });
      return () => { ears.delete(film); off(); };
    },
    lost() {
      const [alone, a] = out.size === 1 ? [...out][0]! : ['', undefined], guilty = a && alone === suspect ? a.film : null, asks = [...out.values(), ...wait.values()].filter(a => 'i' in a);
      careful = guilty === null; good = 0; suspect = careful ? alone || suspect : ''; out.clear(); wait.clear();
      if (guilty !== null) { opens.delete(guilty); ears.get(guilty)?.({ film: guilty, why: ENDS_READER }); }
      for (const a of [...opens.values(), ...asks]) if (a.film !== guilty) wait.set(keyOf(a), a);
      go();
    },
  };
}
