// Who has the last word on the text: the hand in the editor, or the project. Pure, so that every order of events can be tried.
/**
 * `text` is in the editor, `known` is what the project has or was just given. While they differ, the text is a draft.
 * The rule: what the author wrote is never replaced without their yes, and an echo of their own text is never put in again.
 */
export class Sync {
  text: string; known: string;
  /** The project got another code while there was a draft: the author chooses. */
  other: string | null = null;
  /** What was put away for another text, the last one last. Nothing that somebody wrote goes without a word. */
  aside: string[] = [];
  /** Given to the project, not come back yet. */
  private sent: string[] = [];
  constructor(code: string) { this.text = this.known = code; }
  get draft(): boolean { return this.text !== this.known; }

  /** The project has this code now. `take`: it goes into the editor. */
  came(code: string): 'same' | 'take' | 'clash' {
    // The last one: texts that came back together leave nothing behind that would hide a later undo to one of them.
    const i = this.sent.lastIndexOf(code);
    if (i >= 0) { this.sent.splice(0, i + 1); return 'same'; }
    this.sent = [];
    if (code === this.known) return 'same';
    const draft = this.draft;
    this.known = code;
    if (!draft) { this.text = code; this.other = null; return 'take'; }
    if (this.text === code) { this.other = null; return 'same'; }
    this.other = code;
    return 'clash';
  }
  /** `known` goes to the project; the editor keeps `text`. They differ when a rename also reaches a draft. */
  give(known = this.text, text = this.text): string { const was = this.known; this.sent.push(known); if (this.sent.length > 20) this.sent.shift(); this.known = known; this.text = text; if (known === text) this.other = null; return was; }
  /** The project refused it: it is a draft again. */
  refused(was: string): void { this.sent.pop(); this.known = was; }
  away(text = this.draft ? this.text : ''): void { if (text.trim()) this.aside = [...this.aside.filter(t => t !== text), text]; }
  keepMine(): void { this.other = null; }
  takeOther(): string { this.away(); this.text = this.known; this.other = null; return this.text; }
}

/** One piece of typing is one step to undo: until a rest of two seconds, or until one goes on somewhere else. */
export class Burst {
  private n = 0; private at = -Infinity; private line = -1;
  private readonly name: string;
  constructor(name: string) { this.name = name; }
  key(now: number, line: number): string { if (now - this.at > 2000 || Math.abs(line - this.line) > 5) this.n++; this.at = now; this.line = line; return `${this.name} ${this.n}`; }
  end(): void { this.at = -Infinity; }
}

/** The one stretch where two texts differ: so the cursor and the view stay where they were. */
export function change(a: string, b: string): { from: number; to: number; insert: string } | null {
  if (a === b) return null;
  let i = 0, n = Math.min(a.length, b.length);
  while (i < n && a[i] === b[i]) i++;
  let j = 0; n -= i;
  while (j < n && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  // Never between the two halves of one sign.
  if (i > 0 && /[\uD800-\uDBFF]/.test(a[i - 1]!)) i--;
  if (j > 0 && /[\uDC00-\uDFFF]/.test(a[a.length - j]!)) j--;
  return { from: i, to: a.length - j, insert: b.slice(i, b.length - j) };
}

// ── drafts that wait ────────────────────────────────────────────────
/** A text that the project does not have. `base`: the code it was written on. */
export interface Draft { text: string; base: string; at: number; /** What was put aside for it. */ aside?: string[]; /** An answer that waits, over the text. */ waits?: Waits }
/** A pasted answer that is not in use: it has several codes, is perhaps shortened, or would cut wires. `on`: the code of the project when it came. `open`: the author edits the one at `at`; it is their draft, and the others go on waiting. */
export interface Waits { list: { code: string; said: string; short?: true; /** The author wrote in it. */ own?: true }[]; at: number; on: string; open?: true }
const waitsOf = (x: unknown): Waits | undefined => { const w = x as Waits | undefined, list = Array.isArray(w?.list) ? w.list.filter(f => typeof f?.code === 'string').map(f => ({ code: f.code, said: String(f.said ?? ''), ...(f.short === true && { short: true as const }), ...(f.own === true && { own: true as const }) })) : []; return list.length ? { list, at: Math.min(list.length - 1, Math.max(0, Math.trunc(Number(w!.at)) || 0)), on: String(w!.on ?? ''), ...(w!.open === true && { open: true as const }) } : undefined; };
export interface Drafts { get(id: string): Draft | null; put(id: string, d: Draft | null): void }
const KEY = 'artlux.ix.code.drafts', MOST = 30, ROOM = 1_500_000;
/** On this PC, beside the app: not in the project, for a text that cannot run is nobody else's affair. Without a store they last as long as the window. */
export function drafts(store: Pick<Storage, 'getItem' | 'setItem'> | null): Drafts {
  let all = new Map<string, Draft>();
  try { const j: unknown = JSON.parse(store?.getItem(KEY) ?? '{}'); if (typeof j === 'object' && j !== null) for (const [k, d] of Object.entries(j as Record<string, Draft>)) if (typeof d?.text === 'string' && typeof d.base === 'string') all.set(k, { text: d.text, base: d.base, at: Number(d.at) || 0, ...((l => l.length && { aside: l })([d.aside ?? []].flat().filter(t => typeof t === 'string'))), ...((w => w && { waits: w })(waitsOf(d.waits))) }); } catch { /* damaged: begin again */ }
  const save = () => {
    const l = [...all].sort((a, b) => b[1].at - a[1].at);
    let room = ROOM;
    all = new Map(l.slice(0, MOST));
    // The full store of the browser must not take the newest with it: the old ones go first.
    for (let n = l.length; n >= 0; n = n >> 1) { try { store?.setItem(KEY, JSON.stringify(Object.fromEntries(l.slice(0, Math.min(n, MOST)).filter(([, d], i) => (room -= d.text.length + d.base.length + (d.aside?.join('').length ?? 0) + (d.waits?.list.reduce((n, f) => n + f.code.length, d.waits.on.length) ?? 0)) > 0 || !i)))); return; } catch { room = ROOM / 4; } if (!n) return; }
  };
  return { get: id => all.get(id) ?? null, put(id, d) { if (d) all.set(id, d); else if (!all.delete(id)) return; save(); } };
}
