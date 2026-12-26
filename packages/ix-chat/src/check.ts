// What the app asks of a proposal of the chat before the person sees it: no new error, and a visit plays to its end. A beginner cannot tell a broken proposal from a good one.
import { libraryPins } from '@artlux/ix-contracts';
import type { Problem, Project } from '@artlux/ix-contracts';
import type { Simulate } from '@artlux/ix-mcp';
import { checkProject } from '@artlux/ix-project';

/** Null: it fits. Otherwise why not, for the model. `missing`: files that are named and are not in the folder of the piece. */
export type Check = (was: Project, is: Project, missing: readonly string[], signal?: AbortSignal) => Promise<string | null>;

const VISIT = [{ place: 1 as const }, { wait: 12 }, { lift: 1 as const }, { wait: 8 }], MAX_MS = 6000;
const errorsOf = (p: Project, missing: readonly string[]): Problem[] => checkProject(p, libraryPins, f => !missing.includes(f)).filter(x => x.level === 'error');
const STRIP = ' Each strip has one LEDStrip node. For another strip, make it first: {"do":"setOutput","id":"lamp","output":{"kind":"strip","name":"Lamp","count":60}}, and give the node "set": {"Output": "lamp"}.';
/** What the simulation says after its last title: names stand there in quotes and on one line, so no text of a project can pass for a line of it. */
const faults = (said: string): string[] => { const l = said.split('\n'), at = l.indexOf('problems while it played:'); return at < 0 ? [] : l.slice(at + 1).filter(x => x.startsWith('error:')); };

export function createCheck(simulate: Simulate): Check {
  const known = new WeakMap<Project, Promise<string[]>>();
  const play = (p: Project, signal?: AbortSignal) => simulate(p, VISIT, { ...(signal && { signal }), maxMs: MAX_MS });
  return async (was, is, missing, signal) => {
    const had = new Set(errorsOf(was, missing).map(x => JSON.stringify(x))), fresh = errorsOf(is, missing).filter(x => !had.has(JSON.stringify(x)));
    if (fresh.length) return `it makes ${fresh.length} new ${fresh.length > 1 ? 'errors' : 'error'}: ${fresh.slice(0, 4).map(x => x.text).join('; ')}${fresh.some(x => / needs a strip, but /.test(x.text)) ? STRIP : ''}`;
    const said = await play(is, signal).catch((e: unknown) => { if (signal?.aborted) throw e; return e instanceof Error ? e : new Error(String(e)); });
    if (said instanceof Error) return `a visit does not play with it: ${said.message}`;
    const stopped = /^[\d.]+ s: STOPPED: (.*?)\. What follows/m.exec(said);
    if (stopped) return `a visit does not play to its end with it: ${stopped[1]}`;
    const bad = faults(said);
    if (!bad.length) return null;
    if (!known.has(was)) known.set(was, play(was).then(faults, () => []));
    const before = new Set(await known.get(was)), more = bad.filter(x => !before.has(x));
    return more.length ? `while a visit plays: ${more.slice(0, 3).join('; ')}${more.some(x => /Screen has no Output chosen/.test(x)) ? ' A room with one screen has one Screen node: connect the picture to the one that is there (the new wire takes the place of the old one), and remove yours. If the person wants another screen, make it first, such as {"do":"setOutput","id":"left","output":{"kind":"screen","name":"Left","width":1920,"height":1080}}, and give your Screen node "set": {"Output": "left"}.' : more.some(x => /has no Output chosen/.test(x)) ? STRIP : ''}` : null;
  };
}
