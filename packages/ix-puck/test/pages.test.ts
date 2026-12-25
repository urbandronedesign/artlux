// The pages in the designer: what names a page goes with it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Edit, Part } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { removePage, renamePage } from '../src/design.ts';

/** The pages Menu and Light, and this one for all other names. */
const falls = (page: string): Part => { const m = autumn().pucks.menu!; m.graph.nodes.page!.set = { ...m.graph.nodes.page!.set, Otherwise: page }; return m; };
const said = (edits: Edit[]) => edits.flatMap(e => (e.do === 'setSetting' && e.name === 'Otherwise' ? [[e.graph, e.id, e.value]] : []));

test('a page gets another name: Otherwise names it still', () => {
  assert.deepEqual(said(renamePage(falls('Light'), 'Light', 'Lamp')), [['puck:menu', 'page', 'Lamp']]);
  assert.deepEqual([said(renamePage(falls('Light'), 'Menu', 'Start')), said(renamePage(falls(''), 'Light', 'Lamp'))], [[], []], 'another page, or none');
});
test('a page is taken away: Otherwise is empty; the last page stays, and so does its name there', () => {
  assert.deepEqual(said(removePage(falls('Light'), 'Light')), [['puck:menu', 'page', '']]); assert.deepEqual(said(removePage(falls('Light'), 'Menu')), [], 'another page');
  const one = falls('Menu'); for (const n of Object.values(one.graph.nodes)) if (n.machine) n.machine.states = Object.fromEntries(Object.entries(n.machine.states).filter(([, s]) => s.name === 'Menu'));
  const last = removePage(one, 'Menu'); assert.deepEqual([said(last), last.some(e => e.do === 'removeState')], [[], false]);
});
