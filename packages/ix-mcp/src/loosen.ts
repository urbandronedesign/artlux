// What a model writes that is not what the schema says, and can only mean one thing: it is taken here, before the call is looked at.
// A right call passes through as it is. What could mean two things is left alone, so that the check says what to write.
import { DOS, SUGAR } from './edit.ts';
import { outputNames } from './say.ts';
import { MOVE, VERBS, WITH } from './simulate.ts';
import { id, quote, Refusal, some, wrong } from './text.ts';
import type { Schema } from './text.ts';
import type { Project } from '@artlux/ix-contracts';

type Loose = Record<string, unknown>;
const isObject = (v: unknown): v is Loose => typeof v === 'object' && v !== null && !Array.isArray(v);
/** A JSON text that holds an object, as the object; anything else as it came. */
const opened = (v: unknown): unknown => { if (typeof v === 'string' && /^\s*\{/.test(v)) try { const o: unknown = JSON.parse(v); if (isObject(o)) return o; } catch { /* The check says what it should be. */ } return v; };
/** "RenameNode", "rename_node", "rename-node": the same name. */
const squash = (s: string) => s.toLowerCase().replace(/[_-]/g, '');
const nameIn = (v: unknown, names: readonly string[]): string | undefined => { if (typeof v !== 'string') return undefined; const hits = names.filter(n => squash(n) === squash(v)); return hits.length === 1 ? hits[0] : undefined; };

/** The tool that is meant: also with other capitals, without the _, or behind "functions." or "mcp__server__". Undefined: none. */
export function toolName(name: string, names: readonly string[]): string | undefined {
  return names.includes(name) ? name : nameIn(name.replace(/^mcp__.*__/, '').replace(/^.*[./]/, ''), names);
}

// ── the fields of a call ────────────────────────────────────────────
/** A text that is only a number, also "0,5". "1,000" may mean a thousand: it stays a text. */
const NUMBER = /^-?(\d+([.,]\d+)?|[.,]\d+)$/, THOUSANDS = /^-?[1-9]\d{0,2},\d{3}$/;
/** A switch or a number written as a text, where the schema asks for one. What a schema leaves open (the values of nodes) is left open. */
function typed(v: unknown, s: Schema): unknown {
  if (typeof v === 'string') {
    if (s.type === 'boolean') return v === 'true' ? true : v === 'false' ? false : v;
    const t = v.trim(); return (s.type === 'number' || s.type === 'integer') && NUMBER.test(t) && !THOUSANDS.test(t) ? Number(t.replace(',', '.')) : v;
  }
  if (Array.isArray(v)) return s.items ? v.map(x => typed(x, s.items!)) : v;
  return isObject(v) && s.properties ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, Object.hasOwn(s.properties!, k) ? typed(x, s.properties![k]!) : x])) : v;
}
/** Other words for a field, taken only when the field itself is missing and one of them is there. */
const ALIASES: Record<string, [string, string[]]> = { find: ['words', ['query', 'q', 'text', 'name']], simulate: ['script', ['steps', 'moves', 'actions']], see: ['script', ['steps', 'moves', 'actions']] };
/** The arguments once more around the arguments. */
const ENVELOPES = ['arguments', 'input'];
function fields(name: string, args: unknown, schema: Schema): unknown {
  let a = opened(args);
  if (!isObject(a)) return a;
  const k = Object.keys(a);
  if (k.length === 1 && ENVELOPES.includes(k[0]!) && !Object.hasOwn(schema.properties ?? {}, k[0]!)) { const inner = opened(a[k[0]!]); if (isObject(inner)) a = inner; }
  const o = a as Loose, alias = Object.hasOwn(ALIASES, name) ? ALIASES[name] : undefined;
  if (!alias) return o;
  const [field, others] = alias, there = others.filter(x => o[x] !== undefined && o[x] !== null);
  if (there.length !== 1 || (o[field] !== undefined && o[field] !== null)) return o;
  const { [there[0]!]: v, ...rest } = o; return { ...rest, [field]: v };
}

// ── edits ───────────────────────────────────────────────────────────
const EDIT_NAMES: readonly string[] = [...DOS, ...SUGAR];
/** Where a model puts the name of the edit when not in "do". */
const FOR_DO = ['type', 'action', 'op', 'edit', 'kind'];
function edit(given: unknown): unknown {
  const e = opened(given);
  if (!isObject(e)) return e;
  if (e.do !== undefined && e.do !== null) { const n = nameIn(e.do, EDIT_NAMES); return n && n !== e.do ? { ...e, do: n } : e; }
  const at = FOR_DO.filter(k => nameIn(e[k], EDIT_NAMES));
  if (at.length === 1) { const { [at[0]!]: v, do: _, ...rest } = e; return { do: nameIn(v, EDIT_NAMES), ...rest }; }
  // {"addNode": {…}}: the name is the only key.
  const k = Object.keys(e), n = k.length === 1 ? nameIn(k[0], EDIT_NAMES) : undefined, inner = n ? e[k[0]!] : undefined;
  return n && isObject(inner) && !('do' in inner) ? { do: n, ...inner } : e;
}

// ── moves of a visit ────────────────────────────────────────────────
/** What the one other field of {"do": …} may be called, so that "minutes" is never read as seconds. */
const VALUE_NAMES: Record<string, string[]> = { wait: ['seconds'], until: ['state'], go: ['state'], press: ['button'], set: ['channel'], message: ['name'], put: ['object'], take: ['object'], person: ['name'], place: ['puck'], lift: ['puck'], tap: ['at'], down: ['who'], up: ['who'], move: ['who'], clock: ['time'], key: ['name', 'button'], code: ['barcode', 'text'] };
/** A puck by its name: "Puck 1". */
const PUCK = /^\s*puck[\s_-]*(\d)\s*$/i;
/** "place 1", "wait 2", "look", "press puck:menu/start": only where the words can be read one way. */
function written(s: string): Loose | null {
  const [first, ...rest] = s.trim().split(/\s+/), [keyed, to] = Object.hasOwn(KEYED, first!) ? KEYED[first!]! : [], v = keyed ?? nameIn(first, VERBS), one = rest.length === 1 ? rest[0]! : undefined;
  if (v === 'look' || v === 'newVisit') return rest.length ? null : { [v]: true };
  if (v === 'place' || v === 'lift') { const n = one ?? (rest.length === 2 && rest[0]!.toLowerCase() === 'puck' ? rest[1]! : undefined); return n !== undefined && /^\d$/.test(n) ? { [v]: Number(n) } : null; }
  if (v === 'wait') return one !== undefined && NUMBER.test(one) && !THOUSANDS.test(one) ? { wait: Number(one.replace(',', '.')) } : null;
  if (v === 'key') return one !== undefined ? { key: one, ...(to !== undefined && { to }) } : null;
  if (v === 'code') return rest.length ? { code: rest.join(' ') } : null;
  return (v === 'press' || v === 'until' || v === 'go') && one?.includes('/') ? { [v]: one } : null;
}
/** What a key or a reader is called by some: with "to" for a key that goes down, or comes up. */
const KEYED: Record<string, [string, boolean?]> = { scan: ['code'], barcode: ['code'], read: ['code'], keypress: ['key'], pressKey: ['key'], keydown: ['key', true], keyDown: ['key', true], keyup: ['key', false], keyUp: ['key', false] };
/** {"do": "wait", "seconds": 2} and {"action": "press", "target": "puck:menu/start"}. */
function done(m: Loose): Loose {
  const says = ['do', 'action'].filter(k => m[k] !== undefined && m[k] !== null);
  if (says.length !== 1) return m;
  const { [says[0]!]: word, ...others } = m, v = nameIn(word, VERBS);
  // {"do": "key", "key": "Space"}: here the field has the name of the verb.
  if ((v === 'key' || v === 'code') && others[v] !== undefined) return others;
  if (!v || others[v] !== undefined) return m;
  const stays = Object.entries(others).filter(([k]) => WITH[v]?.includes(k)), left = Object.keys(others).filter(k => !WITH[v]?.includes(k));
  if (left.length > 1 || left.some(k => ![...(VALUE_NAMES[v] ?? []), 'value', 'target'].includes(k))) return m;
  if (!left.length && v !== 'look' && v !== 'newVisit') return m;
  return { [v]: left.length ? others[left[0]!] : true, ...Object.fromEntries(stays) };
}
function move(given: unknown): unknown {
  const m = opened(given);
  if (typeof m === 'string') return written(m) ?? m;
  if (!isObject(m)) return m;
  const o: Loose = { ...done(m) };
  for (const [other, [k, to]] of Object.entries(KEYED)) if (other in o && !(k in o)) { o[k] = o[other]; delete o[other]; if (to !== undefined) o.to = to; }
  // A code of a reader is digits as often as not, and a key may be one.
  for (const k of ['key', 'code']) if (typeof o[k] === 'number') o[k] = String(o[k]);
  for (const k of ['place', 'lift', 'puck']) { const n = typeof o[k] === 'string' ? PUCK.exec(o[k]) : null; if (n) o[k] = Number(n[1]); }
  return typed(o, MOVE);
}

/** Where null says something. */
const NULLS: Record<string, string> = { setInput: 'input', setPuck: 'puck', moveArrow: 'before', setSheet: 'sheet', setTracks: 'tracks' };
/** Several things in one move of a visit: one after the other, in the only order that makes sense. */
function apart(m: unknown): unknown[] {
  if (typeof m !== 'object' || m === null || Array.isArray(m)) return [m];
  const o = m as Record<string, unknown>, has = ['newVisit', 'clock', 'go', 'on', 'off', 'put', 'place', 'down', 'move', 'set', 'message', 'turn', 'press', 'key', 'code', 'wait', 'tap', 'up', 'until', 'lift', 'take', 'look'].filter(v => o[v] !== undefined), all = [...new Set(Object.values(WITH).flat())];
  if (!has.length && Array.isArray(o.values) && Object.keys(o).length === 1) return [{ look: true, values: o.values }];
  if (has.length < 2 || ['set', 'turn', 'message'].filter(v => has.includes(v)).length > 1 || Object.keys(o).some(k => !has.includes(k) && !all.includes(k))) return [m];
  return has.map(v => ({ [v]: o[v], ...Object.fromEntries((WITH[v] ?? []).filter(k => o[k] !== undefined).map(k => [k, o[k]])) }));
}
/** What a model writes that is not what the schema says, and can only mean one thing. */
function lenient(name: string, args: unknown): unknown {
  if (typeof args !== 'object' || args === null || Array.isArray(args)) return args ?? {};
  // Null for "nothing": many models fill in every field they were shown.
  const a: Record<string, unknown> = Object.fromEntries(Object.entries(args).filter(([, v]) => v !== null && v !== undefined));
  for (const k of ['edits', 'script', 'at', 'values', 'inputs', 'outputs', 'events']) {
    let v = a[k];
    if (v === undefined) continue;
    if (typeof v === 'string' && /^\s*[[{]/.test(v)) try { v = JSON.parse(v); } catch { /* The check says what it should be. */ }
    a[k] = Array.isArray(v) ? v : v === '' ? [] : [v];
  }
  // Before anything below reads them: the name of an edit, and a move written as text or with "do".
  if (Array.isArray(a.edits)) a.edits = a.edits.map(edit);
  if (Array.isArray(a.script)) a.script = a.script.map(move);
  // An edit that was put inside of one of its own fields: {"arrow": {"do": …}}.
  if (Array.isArray(a.edits)) a.edits = a.edits.map(e => { if (typeof e !== 'object' || e === null || 'do' in e) return e; const inner = Object.values(e).filter(x => typeof x === 'object' && x !== null && 'do' in x); return inner.length === 1 ? { ...Object.fromEntries(Object.entries(e).filter(([, x]) => x !== inner[0])), ...inner[0] as object } : e; });
  // The reason belongs to the whole call: written once more in an edit, it says nothing.
  if (Array.isArray(a.edits)) a.edits = a.edits.map(e => (typeof e === 'object' && e !== null && !Array.isArray(e) ? Object.fromEntries(Object.entries(e as Record<string, unknown>).filter(([k, v]) => k !== 'why' && (v !== null || k === 'machine') || NULLS[(e as { do?: string }).do ?? ''] === k)) : e));
  // A puck UI "of no puck" is for both: left out, that is what is meant.
  if (Array.isArray(a.edits)) a.edits = a.edits.map(e => (typeof e === 'object' && e !== null && (e as { do?: unknown }).do === 'setPuck' && !['puck', 'during', 'states', 'while'].some(k => k in e) ? { ...e, puck: null } : e));
  // A long reason is no reason to send everything again.
  if (typeof a.why === 'string' && a.why.length > 160) a.why = `${a.why.slice(0, 157)}…`;
  // The same for a schedule, whose lists hold lists.
  if (name === 'propose_show') { const bare = (v: unknown): unknown => (Array.isArray(v) ? v.filter(x => x !== null).map(bare) : typeof v === 'object' && v !== null ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== null).map(([k, x]) => [k, bare(x)])) : v); for (const k of Object.keys(a)) a[k] = bare(a[k]); }
  // Wait, then look: the order in which it is meant.
  if (Array.isArray(a.script)) a.script = a.script.map(m => { if (typeof m !== 'object' || m === null || !('wait' in m) || !('until' in m)) return m; /* "Wait until": as long as one of them says. */ const { wait, within, ...rest } = m as Record<string, unknown>; return { ...rest, within: Math.max(Number(within) || 0, (Number(wait) || 0) + 5) }; });
  // {"wait": 1, "values": […]}: wait, then look at them. An empty list asks for nothing.
  if (Array.isArray(a.script)) a.script = a.script.map(m => { if (typeof m !== 'object' || m === null || !Array.isArray(m.values) || 'look' in m) return m; const { values, ...rest } = m as Record<string, unknown>; return (values as unknown[]).length ? { ...rest, values, look: true } : rest; }).flatMap(apart);
  if (name === 'look' && Array.isArray(a.at)) a.at = a.at.filter(x => x !== '');
  for (const k of ['inputs', 'outputs']) if (name.endsWith('_code') && Array.isArray(a[k])) a[k] = (a[k] as unknown[]).map(x => (typeof x === 'string' ? named(x) : x));
  return a;
}
/** "Size" is a number; "Colour: colour" says its kind. */
const named = (s: string) => { const m = /^(.*?)\s*[:(]\s*(\w+)\)?$/.exec(s); return m ? { name: m[1], kind: m[2]!.toLowerCase().replace(/^color$/, 'colour').replace(/^bool(ean)?$/, 'switch').replace(/^string$/, 'text') } : { name: s, kind: 'number' }; };

/** The call as it is meant, and what to tell about a value that was changed. */
export function loosen(name: string, args: unknown, schema: Schema): { args: unknown; said: string[] } {
  let a = fields(name, args, schema);
  if (name === 'find' && isObject(a) && Array.isArray(a.words) && a.words.length && a.words.every(x => typeof x === 'string')) a = { ...a, words: a.words.join(' ') };
  const out = typed(lenient(name, a), schema), said: string[] = [];
  const most = schema.properties?.max?.maximum;
  if (name === 'find' && isObject(out) && most !== undefined && Number.isInteger(out.max) && (out.max as number) > most) { out.max = most; said.push(`Taken as max ${most}, the most.`); }
  return { args: out, said };
}

// ── the example after a wrong call ──────────────────────────────────
/** What was right in the call stays as it was given; only what was wrong or is missing comes from the example. */
export function example(call: object, args: unknown, schema: Schema): object {
  if (!isObject(args)) return call;
  const props = schema.properties ?? {}, passed = Object.keys(args).filter(k => Object.hasOwn(props, k) && wrong(args[k], props[k]!, k) === null);
  if (!passed.length) return call;
  // Too long to say again: the model has it.
  const kept = (v: unknown) => (typeof v === 'string' ? (v.length > 200 ? `${v.slice(0, 200)}…` : v) : JSON.stringify(v).length > 200 ? 'as you sent it' : v), out: Loose = {};
  for (const [k, v] of Object.entries(call)) if (passed.includes(k)) out[k] = kept(args[k]); else if (Object.hasOwn(args, k) || schema.required?.includes(k)) out[k] = v;
  for (const k of passed) out[k] ??= kept(args[k]);
  return out;
}

// ── places that `look` is asked for ─────────────────────────────────
/** The word for the kind of an output, in front of its name. */
const KINDS: Record<string, string> = { screen: 'screen', ecran: 'screen', mur: 'screen', strip: 'strip', ruban: 'strip', bandeau: 'strip', table: 'table' };
const flat = (s: string) => s.normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
/** The one output that has this name, "Wall", or this kind and name, "écran Mur". */
function outputNamed(p: Project, at: string): string | undefined {
  const two = /^\s*(\p{L}+)\s+(.+)$/u.exec(at.normalize('NFC')), kind = two && KINDS[flat(two[1]!)];
  const hits = Object.entries(p.room.outputs).filter(([, o]) => flat(o.name) !== '' && (flat(o.name) === flat(at) || (!!kind && o.kind === kind && flat(o.name) === flat(two![2]!))));
  return hits.length === 1 ? hits[0]![0] : undefined;
}
/** What `look` reads for one place; `read` is how it reads a place that is right. */
export function placed(p: Project, at: string, read: (at: string) => string[]): string[] {
  try { return read(at); } catch (e) {
    if (!(e instanceof Refusal)) throw e;
    const nr = /^puck:\s*(\d+)(?:\/|$)/.exec(at)?.[1];
    if (nr !== undefined && !Object.hasOwn(p.pucks, nr)) {
      const pages = Object.keys(p.pucks).sort().map(k => `puck:${id(k)} ${quote(p.pucks[k]!.name, 40)}`);
      throw new Refusal(`There is no puck UI "${nr}": pucks have numbers, their pages have names. ${pages.length ? `There is: ${some(pages, 20)}.` : 'There is none yet.'}`);
    }
    const out = outputNamed(p, at);
    if (out !== undefined) return [...read(`output:${out}`), `Taken as output:${id(out)}.`];
    const all = outputNames(p).map(o => `output:${id(o.id)} ${quote(o.name, 40)}`);
    throw /[:/]/.test(at) || !all.length || !e.message.includes('there is no graph') ? e : new Refusal(`${e.message}\nThe outputs of the room: ${some(all, 12)}.`);
  }
}
