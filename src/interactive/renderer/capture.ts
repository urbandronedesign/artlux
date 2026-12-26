// The cameras and microphones that nodes ask for: each opened once, however many want it; let go when nobody does, so that its lamp goes out; opened again by itself when it was pulled out or taken.
// Nothing here is recorded or sent. A picture stays until the next one comes, of a microphone only four numbers are kept.
import type { CameraFact, DeviceIs, Filming, Listening, MicFact } from '@artlux/ix-contracts';

export type Kind = 'camera' | 'microphone';
export interface Device { id: string; label: string; group: string }
/** What the browser gives, as far as it is needed here: a test gives another one. */
export interface Opened { /** What it really gives; 0 until the first picture. */ readonly width: number; readonly height: number; readonly image: ImageBitmapSource | null; /** One more with each picture. */ readonly n: number; /** level, bass, middle, treble. */ hear?(): [number, number, number, number]; resize?(width: number, height: number): void; close(): void }
export interface Media { list(kind: Kind): Promise<Device[]>; open(kind: Kind, id: string, o: { width: number; height: number; ended: () => void }): Promise<Opened>; /** What main and the system say to it. */ permit(want: Record<Kind, boolean>): Promise<Record<Kind, boolean>> }

const AGAIN_MS = 3000, KEEP_MS = 1500, /** Open, and no picture for so long. */ DEAF_MS = 6000;
/** Windows writes the number of the maker behind the name: it is no part of it, and another port has the same. Two of one kind are told apart by their order. */
export function named(l: readonly Device[]): (Device & { name: string })[] {
  const seen = new Map<string, number>();
  return l.filter(d => d.id !== 'default' && d.id !== 'communications').map(d => { const base = d.label.replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)\s*$/i, '').trim() || 'Without a name', n = (seen.get(base.toLowerCase()) ?? 0) + 1; seen.set(base.toLowerCase(), n); return { ...d, name: n > 1 ? `${base} (${n})` : base }; });
}
/** '' is the first camera, and of the microphones the one that this PC takes by itself. */
export function pick(l: readonly Device[], name: string): string | null {
  const all = named(l); if (name) return all.find(d => d.name.toLowerCase() === name.toLowerCase())?.id ?? null;
  const usual = l.find(d => d.id === 'default'); return (usual && all.find(d => d.group && d.group === usual.group)?.id) ?? all[0]?.id ?? null;
}
const wrong = (e: unknown): DeviceIs => { const n = (e as { name?: string } | null)?.name ?? ''; return n === 'NotAllowedError' || n === 'SecurityError' ? 'refused' : n === 'NotFoundError' || n === 'OverconstrainedError' ? 'missing' : n === 'NotReadableError' || n === 'AbortError' ? 'busy' : 'broken'; };

/** One device that is open or opens. */
interface Line { kind: Kind; id: string; is: DeviceIs; it: Opened | null; width: number; height: number; left: number | null; n: number; at: number; dead: boolean }
/** What a node calls a device, and what became of it. */
interface Name { kind: Kind; name: string; is: DeviceIs; line: Line | null; next: number; /** It has been there. */ had: boolean; busy: boolean; width: number; height: number }

export function createCapture(media: Media, now: () => number = () => performance.now()) {
  const names = new Map<string, Name>(), lines = new Map<string, Line>(), wants = new Map<unknown, { cameras: readonly Pick<Filming, 'name' | 'width' | 'height'>[]; mics: readonly Pick<Listening, 'name'>[] }>();
  let allowed = '', permits: Promise<Record<Kind, boolean>> = Promise.resolve({ camera: false, microphone: false });
  const key = (kind: Kind, name: string) => `${kind}/${name.toLowerCase()}`;
  /** Main opens the door only for what is needed now, and shuts it afterwards. */
  const permit = () => { const need = { camera: [...names.values()].some(n => n.kind === 'camera') || [...lines.values()].some(l => l.kind === 'camera'), microphone: [...names.values()].some(n => n.kind === 'microphone') || [...lines.values()].some(l => l.kind === 'microphone') }, t = JSON.stringify(need); if (t !== allowed) { allowed = t; permits = media.permit(need).catch(() => ({ camera: false, microphone: false })); } return permits; };
  const shut = (l: Line) => { l.dead = true; l.it?.close(); l.it = null; if (lines.get(`${l.kind}/${l.id}`) === l) lines.delete(`${l.kind}/${l.id}`); };
  /** It ended, or gives nothing any more: all that called it hear so, and try again. */
  const lost = (l: Line, is: DeviceIs) => { if (l.dead) return; shut(l); for (const n of names.values()) if (n.line === l) { n.line = null; n.is = is; n.next = now() + (is === 'gone' ? 300 : AGAIN_MS); } };
  async function open(n: Name): Promise<void> {
    n.busy = true; const mine = () => names.get(key(n.kind, n.name)) === n, fail = (is: DeviceIs) => { n.is = is === 'missing' && n.had ? 'gone' : is; n.next = now() + AGAIN_MS; };
    try {
      if (!(await permit())[n.kind]) { if (mine()) { fail('refused'); n.next = Infinity; } return; }
      const id = pick(await media.list(n.kind), n.name); if (!mine()) return;
      if (id === null) { fail('missing'); return; }
      const k = `${n.kind}/${id}`, had = lines.get(k);
      if (had) { had.left = null; n.line = had; n.is = had.is; return; }
      const l: Line = { kind: n.kind, id, is: 'opening', it: null, width: n.width, height: n.height, left: null, n: 0, at: now(), dead: false }; lines.set(k, l); n.line = l; if (!['busy', 'gone', 'broken'].includes(n.is)) n.is = 'opening';
      try {
        const it = await media.open(n.kind, id, { width: l.width, height: l.height, ended: () => lost(l, 'gone') });
        if (l.dead) { it.close(); return; }
        l.it = it; l.is = 'running'; l.at = now();
      } catch (e) { const is = wrong(e); shut(l); for (const x of names.values()) if (x.line === l) { x.line = null; x.is = is === 'missing' && x.had ? 'gone' : is; x.next = is === 'refused' ? Infinity : now() + AGAIN_MS; } }
    } catch { if (mine()) fail('broken'); } finally { n.busy = false; }
  }
  function step(): void {
    const t = now(), need = new Map<string, { kind: Kind; name: string; width: number; height: number }>();
    const add = (kind: Kind, name: string, width: number, height: number) => { const k = key(kind, name), x = need.get(k); if (x) { if (width * height > x.width * x.height) { x.width = width; x.height = height; } } else need.set(k, { kind, name, width, height }); };
    for (const w of wants.values()) { for (const c of w.cameras) add('camera', c.name, c.width, c.height); for (const m of w.mics) add('microphone', m.name, 0, 0); }
    for (const [k, n] of names) if (!need.has(k)) names.delete(k), n.line = null;
    for (const [k, x] of need) { let n = names.get(k); if (!n) names.set(k, n = { ...x, is: 'opening', line: null, next: 0, had: false, busy: false }); n.width = x.width; n.height = x.height; }
    for (const l of [...lines.values()]) {
      const mine = [...names.values()].filter(n => n.line === l);
      if (!mine.length) { l.left ??= t; if (t - l.left > KEEP_MS && l.is !== 'opening') shut(l); continue; }
      l.left = null; if (l.is !== 'running' || !l.it) continue;
      const big = mine.reduce((a, b) => (b.width * b.height > a.width * a.height ? b : a)); if (big.width !== l.width || big.height !== l.height) { l.width = big.width; l.height = big.height; l.it.resize?.(big.width, big.height); }
      if (l.kind === 'camera') { if (l.it.n !== l.n) { l.n = l.it.n; l.at = t; } else if (t - l.at > DEAF_MS) { lost(l, 'broken'); continue; } }
      for (const n of mine) { n.is = l.kind === 'camera' && !l.it.n ? 'opening' : 'running'; n.had = true; }
    }
    for (const n of names.values()) if (!n.line && !n.busy && t >= n.next) void open(n);
    void permit();
  }
  const of = (kind: Kind, name: string) => names.get(key(kind, name));
  return {
    /** What this visit needs now. Asked in each image. */
    want(who: unknown, cameras: Iterable<Filming>, mics: Iterable<Listening>) { wants.set(who, { cameras: [...cameras], mics: [...mics] }); if (names.size || lines.size || wants.get(who)!.cameras.length || wants.get(who)!.mics.length) step(); },
    leave(who: unknown) { wants.delete(who); step(); },
    /** Something was plugged in or out: it is looked at now, and not at the next turn. */
    changed() { for (const n of names.values()) if (!n.line && n.next !== Infinity) n.next = 0; step(); }, step,
    /** `busy`: somebody has a device, or it is still to be shut. */
    get busy() { return names.size + lines.size > 0; },
    facts(): { cameras: Record<string, CameraFact>; mics: Record<string, MicFact> } {
      const cameras: Record<string, CameraFact> = {}, mics: Record<string, MicFact> = {};
      for (const n of names.values()) if (n.kind === 'camera') { const on = n.is === 'running' && n.line?.it; cameras[n.name] = { is: n.is, width: on ? on.width : 0, height: on ? on.height : 0 }; } else { const [level, bass, middle, treble] = n.is === 'running' ? n.line?.it?.hear?.() ?? [0, 0, 0, 0] : [0, 0, 0, 0]; mics[n.name] = { is: n.is, level, bass, middle, treble }; }
      return { cameras, mics };
    },
    /** The newest picture of a camera, for the pages that draw. It opens nothing: only a node does. */
    look(name: string): { image: ImageBitmapSource | null; width: number; height: number; n: number; why: string | null } { const it = of('camera', name)?.line?.it; return it?.image ? { image: it.image, width: it.width, height: it.height, n: it.n, why: null } : { image: null, width: 0, height: 0, n: 0, why: null }; },
    get open() { return [...lines.values()].filter(l => l.it).map(l => `${l.kind}/${l.id}`); },
  };
}
export type Capture = ReturnType<typeof createCapture>;
