// A zone trigger as a SENTENCE, for somebody who does not see the graph: the assistant (SDK SmTriggerContribution.explain).
// describeZoneTrigger writes the edge label, in glyphs that fit on an arrow; a model reads ⌀ and ¬ as noise.
// It also says which zones the rule names and the project no longer has: such a rule never fires, and nothing else says so.
import type { ZoneRule, ZoneTriggerParams } from './zoneTriggers';

const rule = (r: ZoneRule): string => {
  switch (r.edge ?? 'enter') {
    case 'enter': return 'somebody is in';
    case 'exit': return 'nobody is in';
    case 'occupiedFor': return `somebody has been for ${r.seconds ?? 0} s in`;
    case 'emptyFor': return `nobody has been for ${r.seconds ?? 0} s in`;
    case 'countAtLeast': return `at least ${r.n ?? 1} people are in`;
  }
  return 'an unknown rule on';
};

export function explainZoneTrigger(p: ZoneTriggerParams, zones: ReadonlyArray<{ id: string; name?: string }>): { text: string; missing: string[] } {
  const missing: string[] = [];
  const zone = (id: string): string => {
    const z = zones.find((x) => x.id === id);
    if (z) return `zone "${z.name || 'without a name'}"`;
    missing.push(id || 'none chosen');
    return 'a zone that does not exist';
  };
  const text = p.terms?.length
    ? p.terms.map((t) => `${t.not ? 'NOT (' : ''}${rule(t)} ${zone(t.zone)}${t.not ? ')' : ''}`).join((p.match ?? 'all') === 'any' ? ' OR ' : ' AND ')
    : (p.edge ?? 'enter') === 'enter' ? `somebody enters ${zone(p.zoneId ?? '')}`
      : p.edge === 'exit' ? `everybody has left ${zone(p.zoneId ?? '')}` : `${rule(p)} ${zone(p.zoneId ?? '')}`;
  return { text, missing };
}
