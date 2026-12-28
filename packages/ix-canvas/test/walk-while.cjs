// A page of a puck, one button, and a scene in a new block: what waits for a state. `node test/walk.cjs while`.
const path = require('node:path'), assert = require('node:assert/strict'), { open } = require('./browser.cjs');
exports.whiles = async (b, w, h, looks, shots) => {
  const a = await open(b, w, h), p = a.page, W = '.insp [aria-label="While"]', OR = '.insp [aria-label="While: or while another state is active"]'; let count = 0;
  const shot = async name => { if (shots) await a.shot(path.join(shots, `${w}-while-${name.replace(/[^a-z0-9]+/gi, '-')}.png`)); };
  const step = async (name, f) => { count++; try { await f(); await shot(`${count}-${name}`); assert.deepEqual(await p.evaluate(looks), []); assert.deepEqual(a.errors, []); } catch (e) { await shot(`FAILED-${count}-${name}`); e.message = `${w}x${h}, ${name}: ${e.message}`; throw e; } };
  const list = sel => p.evaluate(s => Object.fromEntries([...document.querySelector(s).options].map(o => [o.textContent, o.value])), sel), take = async (sel, word) => { const v = (await list(sel))[word]; assert.ok(v !== undefined, `${word} is in ${JSON.stringify(await list(sel))}`); await a.choose(sel, v); };
  const node = id => a.project(`p => p.root.nodes.${id}`), chips = () => p.evaluate(() => [...document.querySelectorAll('.insp .states .chip')].map(e => e.firstChild.textContent)), start = () => a.project(p => p.pucks.menu.graph.nodes.start.in);
  await step('a page waits for a state, or for one of two', async () => {
    await a.button('Fit'); await a.click('[data-n="puck"] > .h .nm'); await take(W, 'Logic: Quiz'); assert.deepEqual((await node('puck')).states, [{ node: 'logic', state: 'quiz' }]);
    await take(OR, 'Logic: Day'); assert.deepEqual(await chips(), ['Logic: Quiz', 'Logic: Day']);
  });
  await step('taken away again: always', async () => { await a.click('.insp .states .chip button'); assert.deepEqual(await chips(), ['Logic: Day']); await a.click('.insp .states .chip button'); assert.equal((await node('puck')).states, undefined); assert.equal(await p.$eval(W, e => e.value), ''); await take(W, 'Logic: Quiz'); });
  await step('one button: shown, or it works', async () => {
    await a.twice('[data-n="puck"] > .h .nm'); await a.wait(250); await a.click('[data-n="start"] > .h .nm'); await take(W, 'Logic: Quiz'); const refs = [{ graph: 'root', node: 'logic', state: 'quiz' }];
    assert.deepEqual((await start()).Show, { states: refs }); await shot('shown'); await a.button('works', '.insp .row.while'); const now = await start(); assert.deepEqual(now.Enabled, { states: refs }); assert.equal(now.Show, undefined);
  });
  await step('the Automata goes into a new block, and both links go along', async () => {
    await a.click('.crumbs button'); await a.wait(200); await a.click('[data-n="logic"] > .h .nm'); await p.keyboard.down('Shift'); for (const id of ['water', 'day', 'eve', 'quiz']) await a.click(`[data-n="${id}"] > .h .nm`); await p.keyboard.up('Shift'); await a.key('g', 'Control'); await a.wait(200);
    const at = await a.project(p => Object.keys(p.blocks).find(k => p.blocks[k].graph.nodes.logic)); assert.ok(at, 'it is in a block');
    assert.deepEqual((await node('puck')).states, [{ graph: `block:${at}`, node: 'logic', state: 'quiz' }]); assert.deepEqual((await start()).Enabled.states, [{ graph: `block:${at}`, node: 'logic', state: 'quiz' }]);
  });
  await p.close(); return count;
};
