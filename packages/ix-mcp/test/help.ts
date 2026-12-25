// A host in memory, as the app will be one: it applies, it can propose, it can run a piece.
import assert from 'node:assert/strict';
import { libraryPins } from '@artlux/ix-contracts';
import type { Edit, Project } from '@artlux/ix-contracts';
import { applyEdits } from '@artlux/ix-project';
import { createTools } from '../src/index.ts';
import type { Host, ToolOptions, Tools } from '../src/index.ts';

export const empty = (): Project => ({ format: 1, name: 'Empty', root: { nodes: {}, wires: [] }, blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: {} } });
export function freeze<T>(v: T): T { if (typeof v === 'object' && v !== null && !Object.isFrozen(v)) { Object.freeze(v); for (const x of Object.values(v)) freeze(x); } return v; }

export class Desk {
  past: { id: string; before: Project }[] = []; now: Project; calls: { edits: Edit[]; why: string }[] = []; steps = 0; tools: Tools;
  constructor(p: Project, more: Partial<Host> = {}, options: ToolOptions = {}) {
    this.now = freeze(p);
    this.tools = createTools({
      project: () => this.now,
      apply: (edits, why, on) => {
        if (on !== this.now) return { ok: false, changed: true, reason: 'another project' };
        this.calls.push({ edits, why }); const r = applyEdits(this.now, edits, libraryPins); if (!r.ok) return r;
        const id = `step${++this.steps}`; this.past.push({ id, before: this.now }); this.now = freeze(r.project); return { ok: true, id };
      },
      undo: id => { const s = this.past.at(-1); if (s?.id !== id) return { ok: false, reason: 'not the newest step' }; this.past.pop(); this.now = s.before; return { ok: true }; },
      ...more,
    }, options);
  }
  async ok(name: string, args: object = {}): Promise<string> { const r = await this.tools.call(name, args); assert.equal(r.isError, false, r.text); return r.text; }
  async no(name: string, args: unknown = {}): Promise<string> { const r = await this.tools.call(name, args); assert.equal(r.isError, true, r.text); return r.text; }
  async rev(): Promise<string> { return /, rev (\w+)\./.exec(await this.ok('look', { at: ['room'] }))![1]!; }
  async edit(edits: unknown[], why = 'test'): Promise<string> { return this.ok('edit', { rev: await this.rev(), why, edits }); }
  async noEdit(edits: unknown[]): Promise<string> { const before = this.now, t = await this.no('edit', { rev: await this.rev(), why: 'test', edits }); assert.equal(this.now, before, 'nothing changed'); return t; }
}
