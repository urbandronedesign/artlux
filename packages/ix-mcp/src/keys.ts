// The keys of KeyIn as an assistant says them: which name is a key, what a key of the keyboard gives when it goes down, and which node asks for it.
import { KEY_IN, KEY_SOURCES, keyMatches, keysAsked } from '@artlux/ix-contracts';
import type { GraphNode, KeySource, Project } from '@artlux/ix-contracts';
import { graphs } from '@artlux/ix-project';
import { find } from './say.ts';
import { id, json, line, quote, some } from './text.ts';

/** The places of a keyboard, as the browser calls them: all of them (UI Events KeyboardEvent code), for a button box may send any, and of one that is missing here it would be said that it is no key. Not Escape, Ctrl, Alt and Windows: those are never of a piece. */
const PLACES = ['Space', 'Enter', 'Tab', 'Backspace', 'Delete', 'Insert', 'Home', 'End', 'PageUp', 'PageDown', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Minus', 'Equal', 'Comma', 'Period', 'Slash', 'Backslash', 'IntlBackslash', 'Semicolon', 'Quote', 'Backquote', 'BracketLeft', 'BracketRight', 'CapsLock', 'ShiftLeft', 'ShiftRight', 'ContextMenu', 'PrintScreen', 'ScrollLock', 'Pause', 'NumLock',
  'NumpadEnter', 'NumpadAdd', 'NumpadSubtract', 'NumpadMultiply', 'NumpadDivide', 'NumpadDecimal', ...[...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map(c => `Key${c}`), ...[...'0123456789'].flatMap(c => [`Digit${c}`, `Numpad${c}`]), ...Array.from({ length: 24 }, (_, i) => `F${i + 1}`),
  'MediaPlayPause', 'MediaStop', 'MediaTrackNext', 'MediaTrackPrevious', 'MediaSelect', 'AudioVolumeUp', 'AudioVolumeDown', 'AudioVolumeMute',
  'NumpadEqual', 'NumpadComma', 'NumpadParenLeft', 'NumpadParenRight', 'NumpadBackspace', 'NumpadClear', 'NumpadClearEntry', 'NumpadHash', 'NumpadStar', 'NumpadMemoryAdd', 'NumpadMemoryClear', 'NumpadMemoryRecall', 'NumpadMemoryStore', 'NumpadMemorySubtract',
  'BrowserBack', 'BrowserForward', 'BrowserHome', 'BrowserRefresh', 'BrowserSearch', 'BrowserStop', 'BrowserFavorites', 'LaunchApp1', 'LaunchApp2', 'LaunchMail', 'Power', 'Sleep', 'WakeUp', 'Eject', 'Fn', 'FnLock', 'Help',
  'Again', 'Copy', 'Cut', 'Find', 'Open', 'Paste', 'Props', 'Select', 'Undo', 'IntlRo', 'IntlYen', 'KanaMode', 'Convert', 'NonConvert', 'Hiragana', 'Katakana', 'Lang1', 'Lang2', 'Lang3', 'Lang4', 'Lang5'];
const PLACE = new Map(PLACES.map(x => [x.toLowerCase(), x]));
/** What a person or a model calls a key. */
const ALSO: Record<string, string> = { spacebar: 'Space', espace: 'Space', barredespace: 'Space', return: 'Enter', entrée: 'Enter', up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', uparrow: 'ArrowUp', downarrow: 'ArrowDown', leftarrow: 'ArrowLeft', rightarrow: 'ArrowRight', del: 'Delete', shift: 'ShiftLeft' };
export const KEY_SAID = 'one character, as "1" or "a", or a name: Space, Enter, ArrowLeft, Digit1, KeyA';

/** The name of a key of the keyboard that is meant, as the setting *Key* takes it. Null: no key, and nothing would be heard. */
export function keyMeant(said: string): string | null {
  if ([...said].length === 1) return said;
  const t = said.trim(), one = /^(?:the\s+)?key\s+(\S)$|^(\S)\s+key$/i.exec(t);
  if ([...t].length === 1) return t;
  if (one) return one[1] ?? one[2]!;
  const flat = t.toLowerCase().replace(/^the\s+/, '').replace(/[\s_-]+/g, ''), bare = flat.replace(/(?<=.)key$/, '');
  return PLACE.get(flat) ?? ALSO[flat] ?? PLACE.get(bare) ?? ALSO[bare] ?? null;
}
/** Is what stands in *Key* that very name? A small or a capital one is the same. */
const right = (key: string): boolean => (key.length > 1 ? keyMeant(key)?.toLowerCase() === key.trim().toLowerCase() : key !== '');

const MARKS: Record<string, string> = { ',': 'Comma', '.': 'Period', '-': 'Minus', '=': 'Equal', '/': 'Slash', ';': 'Semicolon', ' ': 'Space' };
/** A key of an English keyboard as the browser says it: its place and what it gives. A node may ask for either. */
export function onKeyboard(name: string): { code: string; key: string } {
  if ([...name].length === 1) return { code: /^[a-z]$/i.test(name) ? `Key${name.toUpperCase()}` : /^\d$/.test(name) ? `Digit${name}` : MARKS[name] ?? name, key: name };
  const letter = /^Key([A-Z])$/.exec(name)?.[1]?.toLowerCase() ?? /^(?:Digit|Numpad)(\d)$/.exec(name)?.[1] ?? Object.keys(MARKS).find(k => MARKS[k] === name);
  return { code: name, key: letter ?? name };
}

export interface KeyNode { path: string; node: string; at: string; source: KeySource; key: string }
const sourceOf = (n: GraphNode): KeySource => KEY_SOURCES.find(s => s === n.set?.Source) ?? 'Keyboard';
export const keyNodes = (p: Project): KeyNode[] => graphs(p).flatMap(({ path, graph }) => Object.entries(graph.nodes).filter(([, n]) => n.use === KEY_IN).map(([node, n]) => ({ path, node, at: `${path}/${node}`, source: sourceOf(n), key: String(n.set?.Key ?? '') })));
const fix = (k: KeyNode, name: string, value: string) => json({ do: 'setSetting', ...(k.path !== 'root' && { graph: k.path }), id: k.node, name, value });
/** A KeyIn that hears nothing, whatever is pressed, with the edit that repairs it. By its place, for one list of loose ends. */
export function deafKeys(p: Project): [KeyNode, string][] {
  return keyNodes(p).flatMap((k): [KeyNode, string][] => {
    if (k.source === 'Reader') return [];
    const example = k.source === 'Gamepad' ? 'Button 1' : k.source === 'MIDI' ? 'Note 60' : 'Space';
    if (!k.key) return [[k, `KeyIn ${k.at} has no Key, so it hears nothing: ${fix(k, 'Key', example)}. Ask the author which button it is.`]];
    if (k.source !== 'Keyboard' || right(k.key)) return [];
    const meant = keyMeant(k.key);
    return [[k, `KeyIn ${k.at} asks for ${quote(k.key, 40)}, which is no key, so it hears nothing: ${meant ? fix(k, 'Key', meant) : `its Key is ${KEY_SAID}`}.`]];
  });
}

/** "space bar" for the Key of a KeyIn of the keyboard: taken as the contract has it, which takes any text and then hears nothing. Looks at every edit. */
export function keyNames(p: Project, list: unknown[], say: (k: number, s: string) => void): unknown[] {
  type Obj = Record<string, any>;
  const isObj = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x), made = new Map<string, Obj>();
  return list.map((e, i) => {
    if (!isObj(e)) return e;
    const taken = (value: unknown, source: unknown): string | null => {
      if (typeof value !== 'string' || (source ?? 'Keyboard') !== 'Keyboard' || right(value)) return null;
      const meant = value === '' ? null : keyMeant(value);
      if (meant !== null) say(i, `Taken as ${meant}.`);
      return meant;
    };
    const node = (n: unknown): unknown => { if (!isObj(n) || n.use !== KEY_IN || !isObj(n.set)) return n; const meant = taken(n.set.Key, n.set.Source); return meant === null ? n : { ...n, set: { ...n.set, Key: meant } }; };
    if (e.do === 'addNode' && isObj(e.node)) { made.set(`${e.graph ?? 'root'} ${e.id}`, e.node); const n = node(e.node); return n === e.node ? e : { ...e, node: n }; }
    if (e.do === 'addPart' && isObj(e.part?.graph?.nodes)) return { ...e, part: { ...e.part, graph: { ...e.part.graph, nodes: Object.fromEntries(Object.entries(e.part.graph.nodes as Obj).map(([k, n]) => [k, node(n)])) } } };
    if (e.do === 'setSetting' && e.name === 'Key') {
      const path = String(e.graph ?? 'root'), there = graphs(p).find(g => g.path === path)?.graph.nodes, n = made.get(`${path} ${e.id}`) ?? (there && Object.hasOwn(there, String(e.id)) ? there[String(e.id)] : undefined);
      if (n?.use !== KEY_IN) return e;
      const meant = taken(e.value, n.set?.Source);
      return meant === null ? e : { ...e, value: meant };
    }
    return e;
  });
}

/** What the KeyIns of the project ask for, in words. */
export function asked(p: Project): string {
  const a = keysAsked(p), l = [...Object.entries(a.keys).flatMap(([source, keys]) => keys.map(k => `${quote(k, 40)}${source === 'Keyboard' ? '' : ` (${source})`}`)), ...(a.reader ? ['codes of a reader ({"code": "…"})'] : [])];
  return l.length ? `The keys that are asked for: ${some(l, 12)}.` : `No node hears a key. Add one: ${json({ do: 'addNode', id: 'button', node: { use: KEY_IN, set: { Key: 'Space' } } })}, or with "set": {"Source": "Reader"} for a barcode reader.`;
}

export interface KeyMeant { source: Exclude<KeySource, 'Reader'>; /** As the node asks for it, or as it was said. */ name: string }
const tight = (s: string) => s.replace(/\s+/g, '').toLowerCase();
/** The KeyIn that is named: "root/red", "red", or its name. Null: no such node. */
export function keyNode(p: Project, said: string): KeyNode | null {
  try { const f = find(p, said); return f.node?.use === KEY_IN && !f.chain.length ? { path: f.path, node: f.id!, at: `${f.path}/${f.id}`, source: sourceOf(f.node), key: String(f.node.set?.Key ?? '') } : null; } catch { return null; }
}
/** A key by its place name or by one character, small or capital, or the node that asks for it. A text: what is wrong, and what would be right. */
export function keyOf(p: Project, said: string): KeyMeant | string {
  const a = keysAsked(p), meant = keyMeant(said), is = onKeyboard(meant ?? said);
  if (meant !== null && a.keys.Keyboard.some(k => keyMatches(k, { code: is.code, char: is.key }))) return { source: 'Keyboard', name: meant === ' ' ? 'Space' : meant };
  for (const source of ['Gamepad', 'MIDI'] as const) { const k = a.keys[source].find(k => tight(k) === tight(said)); if (k !== undefined) return { source, name: k }; }
  const n = keyNode(p, said);
  if (n) {
    if (n.source === 'Reader') return `${line(n.at, 120)} is a barcode reader: it takes codes, as {"code": "4006381333931"}.`;
    const deaf = deafKeys(p).find(([k]) => k.at === n.at);
    return deaf ? deaf[1] : { source: n.source, name: n.key };
  }
  return `no node hears the key ${quote(said, 40)}. ${asked(p)}${meant === null && said.length > 1 ? ` A key is ${KEY_SAID}, or the id of a KeyIn, as ${id('root/button')}.` : ''}`;
}
