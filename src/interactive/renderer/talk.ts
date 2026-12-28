// What the devices of the room said, for the visit of each project; and what a visit says to them. The sockets are in the main process (main/talk.ts).
import type { Project, Said, TalkFacts } from '@artlux/ix-contracts';
import type { TalkSide } from '@artlux/ix-canvas';
import { echo } from '@artlux/ix-play';
import type { TalkBatch, TalkNow } from '../preload/talk.ts';

interface Hears { take(b: TalkBatch): void }
const visits = new Map<number, Hears>(), NOTHING: TalkFacts = {};
let heard = false, lists: { session: number; now: TalkNow; at: number } | null = null;
const ears = new Set<() => void>();
function hear() {
  if (heard) return; heard = true;
  // A visit that is not there any more must not hold up the next one.
  window.ix.onTalk(b => { const v = visits.get(b.session); if (v) v.take(b); else window.ix.talk({ is: 'got', turn: b.turn }); });
  window.ix.onDevicesNow(({ session, now }) => { lists = { session, now, at: performance.now() }; for (const f of [...ears]) f(); });
}
hear();
/** For the list on the page Outputs. `at`: when it was written, by the clock of this window. */
export const talkSide = (session: number): TalkSide => ({
  now() { const l = lists?.session === session ? lists : null, more = l ? performance.now() - l.at : 0, on = <T extends { ago: number }>(x: T | null): T | null => x && { ...x, ago: x.ago + more }; return l ? Object.fromEntries(Object.entries(l.now).map(([id, d]) => [id, { ...d, heard: on(d.heard), said: on(d.said) }])) : {}; },
  on(f) { ears.add(f); return () => { ears.delete(f); }; },
  allow: (device, on, sends) => window.ix.device(session, { do: 'allow', device, on, ...(sends && { sends }) }), send: (device, name, value) => window.ix.device(session, { do: 'try', device, name, value }),
});

export interface Talk { /** Since it was asked last; see `SimOptions.talk`. */ facts(): TalkFacts | undefined; said(l: readonly Said[] | undefined): void; stop(): void }
/** `real`: the piece itself, or a project of a show. Everything else is only tried: what it says to a device comes back to it. */
export function createTalking(session: number, real: boolean, devices: () => Project['room']['devices']): Talk {
  let facts: TalkFacts | undefined, waiting: TalkBatch | null = null, told: Said[] = [], quiet = true;
  if (!real) return { facts() { facts = echo(devices(), facts, told); told = []; return facts; }, said(l) { if (l) told.push(...l.slice(0, 1000)); }, stop() {} };
  const me: Hears = { take(b) { waiting = b; } };
  visits.set(session, me); window.ix.talk({ is: 'ready', session });
  return {
    facts() {
      if (!devices()) facts = undefined; else facts ??= NOTHING;
      const b = waiting;
      if (!b) { if (!quiet && facts) { quiet = true; facts = Object.fromEntries(Object.entries(facts).map(([id, { heard: _, ...f }]) => [id, f])); } return facts; }
      waiting = null; window.ix.talk({ is: 'got', turn: b.turn });
      if (!facts) return undefined;
      const was = facts; quiet = false;
      return facts = Object.fromEntries(b.all.flatMap(id => {
        const { heard: _, ...old } = Object.hasOwn(was, id) ? was[id]! : { heard: undefined, now: undefined }, c = Object.hasOwn(b.devices, id) ? b.devices[id]! : undefined;
        if (!c) return 'kind' in old ? [[id, old]] : [];
        const now = { ...(c.fresh ? {} : old.now), ...c.now };
        return [[id, { kind: c.kind, there: c.there, open: c.open, links: c.links, ...(c.wrong !== null && { wrong: c.wrong }), ...(c.asks && { asks: true as const }), now, ...(c.heard && { heard: c.heard }) }]];
      }));
    },
    said(l) { if (l?.length) window.ix.talk({ is: 'said', session, said: l.slice(0, 2000) }); },
    stop() { if (visits.get(session) === me) visits.delete(session); if (waiting) window.ix.talk({ is: 'got', turn: waiting.turn }); },
  };
}
