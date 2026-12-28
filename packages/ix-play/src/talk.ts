// A room without its devices: what is sent to one comes back from it. So a help patch, a trial and a rehearsal show what a message does, and nothing leaves the PC.
import { PLAIN_NAME } from '@artlux/ix-contracts';
import type { Project, Said, TalkFacts, TalkValue } from '@artlux/ix-contracts';

/** What the devices of this project would say in the next image. The same object as long as nothing is said and nothing was. Undefined: the room has none. */
export function echo(devices: Project['room']['devices'], was: TalkFacts | undefined, said: readonly Said[] = []): TalkFacts | undefined {
  if (!devices) return undefined;
  const ids = Object.keys(devices), heard = new Map<string, { name: string; value: TalkValue }[]>();
  // Over the wire a plain value has no name, and a switch is 1 or 0 by OSC.
  for (const s of said) if (Object.hasOwn(devices, s.device)) { const osc = devices[s.device]!.kind === 'osc', bit = <T extends number | string | boolean>(v: T) => (osc && typeof v === 'boolean' ? Number(v) : v); heard.set(s.device, [...heard.get(s.device) ?? [], { name: s.name || PLAIN_NAME, value: Array.isArray(s.value) ? s.value.map(bit) : bit(s.value) }]); }
  if (was && !heard.size && ids.length === Object.keys(was).length && ids.every(id => Object.hasOwn(was, id) && was[id]!.kind === devices[id]!.kind && !was[id]!.heard)) return was;
  return Object.fromEntries(ids.map(id => {
    const { heard: _, ...old } = was && Object.hasOwn(was, id) && was[id]!.kind === devices[id]!.kind ? was[id]! : { heard: undefined, now: undefined }, l = heard.get(id);
    return [id, { kind: devices[id]!.kind, there: true, open: true, links: 1, ...(old.now && { now: old.now }), ...(l && { now: { ...old.now, ...Object.fromEntries(l.map(h => [h.name, h.value])) }, heard: l }) }];
  }));
}
