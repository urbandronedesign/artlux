import '../../packages/ix-map/test/hook.ts';
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { libraryPins } from '@artlux/ix-contracts';
import type { Project } from '@artlux/ix-contracts';
import { applyEdits, checkProject, saveProject } from '@artlux/ix-project';
import { openDropped, openRecovery, openState } from '../../src/interactive/main/keep.ts';
import { createProjects } from '../../src/interactive/main/projects.ts';
import { startsFor } from '../../src/interactive/renderer/starts.ts';

const ends: (() => unknown)[] = []; after(async () => { for (const e of ends) await e(); });
async function begin(what: 'new' | 'bare'): Promise<Project> {
  const profile = mkdtempSync(join(tmpdir(), 'ix-begin-')), keeper = await openState(profile);
  ends.push(async () => { await keeper.flush(); rmSync(profile, { recursive: true, force: true }); });
  const projects = createProjects(keeper, openRecovery(profile), openDropped(profile), { opened() {}, moved() {} }), r = await projects.start(what);
  assert.ok(r.ok, r.ok ? '' : r.reason);
  return r.opened.project;
}
const screen = (name: string) => ({ kind: 'screen' as const, name, width: 1920, height: 1080 });
/** Written out as it was before there were two: not one byte of it may change. */
const WITH: Project = { format: 1, name: 'Untitled', root: { nodes: {}, wires: [] }, blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: { table: { kind: 'table', name: 'Table', widthMm: 1660, heightMm: 930 }, wall: screen('Wall'), side: screen('SideScreen') } } } as Project;

test('a new project with a table is what it was', async () => {
  const p = await begin('new');
  assert.equal(JSON.stringify(p), JSON.stringify(WITH));
  assert.deepEqual(saveProject(p), saveProject(WITH));
});
test('a new project without a table has two screens in full HD and nothing else', async () => {
  const p = await begin('bare');
  assert.deepEqual(p.room.outputs, { screen1: screen('Screen 1'), screen2: screen('Screen 2') });
  assert.deepEqual([p.root.nodes, p.blocks, p.pucks, p.channels, p.room.objects, p.room.devices], [{}, {}, {}, {}, undefined, undefined]);
  assert.deepEqual(checkProject(p, libraryPins), []);
});
test('each beginning that is offered works in its room, and none wants a table where there is none', async () => {
  const names = async (what: 'new' | 'bare') => {
    const p = await begin(what);
    return startsFor(p).map(s => {
      const r = applyEdits(p, s.edits, libraryPins); assert.ok(r.ok, r.ok ? '' : `${s.name}: ${r.reason}`);
      assert.deepEqual(checkProject(r.project, libraryPins).filter(x => x.level === 'error'), [], s.name);
      for (const n of Object.values(r.project.root.nodes)) if (typeof n.set?.Output === 'string') assert.ok(n.set.Output in r.project.room.outputs, `${s.name}: ${n.set.Output}`);
      return s.name;
    });
  };
  assert.deepEqual(await names('new'), ['A film on the wall', 'A puck with a button', 'A button that starts a film']);
  assert.deepEqual(await names('bare'), ['A film on the wall', 'A circle that moves']);
});
