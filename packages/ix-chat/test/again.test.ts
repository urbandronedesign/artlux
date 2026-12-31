// A busy server, a broken stream, a comma too many, a model that goes in circles or forgets: none of them costs the wish.
import test from 'node:test';
import assert from 'node:assert/strict';
import { applyEdits } from '@artlux/ix-project';
import { libraryPins } from '@artlux/ix-contracts';
import type { Edit, Project } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { createTools, INSTRUCTIONS } from '@artlux/ix-mcp';
import { createTalk, SYSTEM, Trouble, wordsOf } from '../src/index.ts';
import type { Code, Hooks, Model, Reply } from '../src/index.ts';
import { falseModel, told } from './false-model.ts';
import type { Answer, Asked } from './false-model.ts';

const KINDS = ['openai', 'claude'] as const;
const rename = (name: string, why = 'x') => ({ name: 'edit', args: { why, edits: [{ do: 'renameNode', graph: 'root', id: 'eve', name }] } }), EDIT = { calls: [rename('Evening')] };
/** `pause`: false for the real wait. Else it is only written down. */
async function set(kind: (typeof KINDS)[number], answer: (a: Asked, n: number) => Answer, o: { pause?: false; room?: number } = {}) {
  let now: Project = autumn(); const m = await falseModel(answer), waits: number[] = [], proposals: Project[] = [];
  const tools = createTools({ project: () => now, propose: async (edits: Edit[], _why: string, on: Project) => { const r = applyEdits(on, edits, libraryPins); if (!r.ok) return r; proposals.push(now = r.project); return { ok: true, id: `p${proposals.length}` }; } } as never);
  const model: Model = { kind, url: m.url, model: kind === 'claude' ? 'claude-opus-5-6' : 'false', key: 'k', ...(o.room && { room: o.room }) };
  return { m, waits, proposals, get now() { return now; }, talk: createTalk({ model, system: SYSTEM, tools: async () => tools, ...(o.pause !== false && { pause: async (ms: number) => { waits.push(ms); } }) }) };
}
/** The words as a person sees them, and what was said of the waiting. */
function eyes() {
  const see = { words: '', drops: 0, waits: [] as (Code | null)[] };
  const hooks: Hooks = { onText: t => { see.words += t; }, onDrop: () => { see.words = ''; see.drops++; }, onWait: c => { see.waits.push(c); } };
  return { see, hooks };
}
const trouble = (code: Code) => (e: unknown) => e instanceof Trouble && e.code === code;
const bytes = (a: Asked) => JSON.stringify(a);

for (const kind of KINDS) {
  test(`${kind}: a busy server is asked again, the same question byte for byte`, async () => {
    const s = await set(kind, (_, n) => (n < 2 ? { status: 503 } : n === 2 ? EDIT : { text: 'Done.' })), e = eyes();
    assert.deepEqual(await s.talk.say('Rename the evening', e.hooks), { end: 'done' }); assert.equal(s.proposals.length, 1); assert.equal(s.m.asked.length, 4);
    assert.equal(bytes(s.m.asked[1]!), bytes(s.m.asked[0]!)); assert.equal(bytes(s.m.asked[2]!), bytes(s.m.asked[0]!));
    assert.deepEqual(s.waits, [2000, 6000]); assert.deepEqual(e.see.waits, ['busy', 'busy', null]); s.m.stop();
  });
  test(`${kind}: busy for ever ends after four questions, and what was proposed still waits`, async () => {
    const s = await set(kind, (_, n) => (n === 0 ? EDIT : { status: 503 }));
    await assert.rejects(s.talk.say('Rename the evening'), trouble('busy')); assert.equal(s.m.asked.length, 5); assert.equal(s.proposals.length, 1); assert.deepEqual(s.waits, [2000, 6000, 15000]); s.m.stop();
  });
  test(`${kind}: half a sentence of a broken stream is taken back, and nothing of it is kept`, async () => {
    const s = await set(kind, (_, n) => (n === 0 ? EDIT : n === 1 ? { text: 'half a sen', cut: true } : { text: 'Done.' })), e = eyes();
    assert.deepEqual(await s.talk.say('Rename the evening', e.hooks), { end: 'done' }); assert.equal(e.see.words, 'Done.'); assert.equal(e.see.drops, 1); assert.deepEqual(e.see.waits, ['cut', null]);
    assert.doesNotMatch(JSON.stringify(s.talk.turns), /half a sen/); assert.equal(bytes(s.m.asked[2]!), bytes(s.m.asked[1]!)); s.m.stop();
  });
  test(`${kind}: a tool under another spelling counts as that tool`, async () => {
    // Six edits that do not fit are too many. Counted under their own name only, they would never be.
    const names: string[] = [], bad = (n: number) => ({ name: 'functions.edit', args: { why: 'x', edits: [{ do: 'renameNode', graph: 'root', id: `none${n}`, name: 'A' }] } }), s = await set(kind, (_, n) => (n < 12 ? { calls: [bad(n)] } : { text: 'Done.' }));
    assert.equal((await s.talk.say('Rename the evening', { onTool: n => { names.push(n); } })).end, 'failed'); assert.ok(s.m.asked.length < 9); assert.deepEqual([...new Set(names)], ['edit']); s.m.stop();
  });
  test(`${kind}: Stop ends the waiting at once`, async () => {
    const s = await set(kind, () => ({ status: 503 }), { pause: false }), c = new AbortController(); let at = 0;
    assert.deepEqual(await s.talk.say('x', { signal: c.signal, onWait: () => setImmediate(() => { at = performance.now(); c.abort(); }) }), { end: 'stopped' });
    assert.ok(performance.now() - at < 50); assert.equal(s.m.asked.length, 1); s.m.stop();
  });
  test(`${kind}: the wait that a server asks for is kept, half a minute at most, and a minute for one message`, async () => {
    let s = await set(kind, (_, n) => (n === 0 ? { status: 429, after: '9' } : { text: 'Done.' })); await s.talk.say('x'); assert.deepEqual(s.waits, [9000]); s.m.stop();
    s = await set(kind, () => ({ status: 429, after: '90' })); await assert.rejects(s.talk.say('x'), trouble('busy')); assert.deepEqual(s.waits, [30000, 30000]); assert.equal(s.m.asked.length, 3); s.m.stop();
  });
  test(`${kind}: a key, a name or credit that is wrong is asked once`, async () => {
    for (const [status, code] of [[401, 'key'], [404, 'no-model'], [402, 'money']] as const) { const s = await set(kind, () => ({ status })); await assert.rejects(s.talk.say('x'), trouble(code)); assert.equal(s.m.asked.length, 1); assert.deepEqual(s.waits, []); s.m.stop(); }
  });
  test(`${kind}: JSON with one thing wrong that can mean only one thing is read`, async () => {
    const good = '{"why":"x","edits":[{"do":"renameNode","id":"eve","name":"E"}]}';
    for (const raw of [`\`\`\`json\n${good}\n\`\`\``, good.replace('"E"}]', '"E",},]'), good.replace('"x"', '"a\nb\tc"')]) {
      const s = await set(kind, (_, n) => (n ? { text: 'ok' } : { calls: [{ name: 'edit', raw }] })); await s.talk.say('x'); assert.doesNotMatch(told(s.m.asked[1]!), /not JSON/, raw); assert.equal(s.proposals.length, 1, raw); s.m.stop();
    }
    // The words of Python are read; what a tool then thinks of them is its own matter.
    const py = await set(kind, (_, n) => (n ? { text: 'ok' } : { calls: [{ name: 'look', raw: '{"a":True,"b":False,"c":None}' }] })); await py.talk.say('x'); py.m.stop();
    assert.deepEqual(py.talk.turns.flatMap(t => (t.who === 'model' ? t.calls.map(c => c.args) : [])), [{ a: true, b: false, c: null }]);
  });
  test(`${kind}: what stands in a text stays, and half a call or a fault is refused with the place`, async () => {
    const run = async (raw: string) => { const s = await set(kind, (_, n) => (n ? { text: 'ok' } : { calls: [{ name: 'edit', raw }] })); await s.talk.say('x'); s.m.stop(); return s; };
    // Repaired outside, and the same letters inside are left alone.
    const kept = await run('{"why":"x","edits":[{"do":"renameNode","id":"eve","name":"a,} True, None ```",}]}'); assert.equal(kept.now.root.nodes.eve!.name, 'a,} True, None ```');
    for (const [raw, says] of [['{"why":"x","edits":[{"do":"renameNode","id":"eve","name":"E', /It stops in the middle\./], ['{"why":"x","edits":[', /It stops in the middle\./], ['{"why":"x","edits":[{"do":"renameNode","id":"eve","name":"E"}]', /It stops in the middle\./], ['{"why":"x","wait":tru', /It stops in the middle\./],
      ['{"why":"x" "edits":[]}', /The fault is after: \\?"\{\\*"why\\*":\\*"x\\*" /], ['{"why":"x","edits":[,]}', /The fault is after/], ["{'why':'x'}", /The fault is after: \\?"\{/], ['[1]', /one object/]] as [string, RegExp][]) {
      const s = await run(raw); assert.match(told(s.m.asked[1]!), says, raw); assert.equal(s.proposals.length, 0, raw);
    }
  });
  test(`${kind}: two changes in turns end`, async () => {
    const s = await set(kind, (_, n) => ({ calls: [rename(n % 2 ? 'A' : 'B', `why ${n}`)] }));
    assert.deepEqual(await s.talk.say('x'), { end: 'limit', what: 'same' }); assert.ok(s.m.asked.length <= 8, String(s.m.asked.length)); s.m.stop();
  });
  test(`${kind}: who only searches is told after fifteen answers, and stopped after twenty-five`, async () => {
    const s = await set(kind, (_, n) => ({ calls: [{ name: 'find', args: { words: `calm ${n}` } }] }));
    assert.deepEqual(await s.talk.say('x'), { end: 'limit', what: 'steps' }); assert.equal(s.m.asked.length, 25);
    const said = s.m.asked.map(a => /searched long enough/.test(told(a))); assert.equal(said.indexOf(true), 15); assert.equal(JSON.stringify(s.m.asked.at(-1)).match(/searched long enough/g)!.length, 1); s.m.stop();
  });
  test(`${kind}: an empty answer is asked once more, also when nothing was made`, async () => {
    const s = await set(kind, (_, n) => (n ? { text: 'Here.' } : {})), e = eyes(); assert.deepEqual(await s.talk.say('x', e.hooks), { end: 'done' }); assert.equal(e.see.words, 'Here.'); assert.match(told(s.m.asked[1]!), /your answer was empty/); s.m.stop();
    const none = await set(kind, () => ({})); await none.talk.say('x'); assert.equal(none.m.asked.length, 2); none.m.stop();
  });
  test(`${kind}: a call written as text does not stay on the screen`, async () => {
    const code = '<tool_call>{"name":"look","arguments":{}}</tool_call>';
    const s = await set(kind, (_, n) => (n ? { text: 'Done.' } : { text: code })), e = eyes(); await s.talk.say('x', e.hooks); assert.equal(e.see.words, 'Done.'); s.m.stop();
    const always = await set(kind, () => ({ text: code })), f = eyes(); await assert.rejects(always.talk.say('x', f.hooks), trouble('no-tools')); assert.equal(f.see.words, ''); assert.equal(f.see.drops, 2); always.m.stop();
  });
}
test('a model whose memory is too short is not asked at all', async () => {
  const s = await set('openai', () => ({ text: 'ok' }), { room: 4096 }); await assert.rejects(s.talk.say('x'), trouble('small')); assert.equal(s.m.asked.length, 0); assert.equal(s.talk.turns.length, 0); s.m.stop();
  const t = await set('openai', () => ({ text: 'ok' }), { room: 16384 }); assert.deepEqual(await t.talk.say('x'), { end: 'done' }); t.m.stop();
  assert.match(wordsOf(new Trouble('small'), 'M'), /16,000 tokens or more/); assert.match(wordsOf(new Trouble('small'), 'M', 'fr'), /16 000 tokens ou plus/);
});
test('no answer is asked once more without a wait; a program that was never reached is not waited for', async () => {
  const go = async (code: Code, first: boolean) => {
    let n = 0; const waits: number[] = [], call: Reply = { text: '', calls: [{ id: 'c', name: 'look', args: {} }], end: 'calls', size: 0 };
    const talk = createTalk({ model: { kind: 'openai', url: 'x', model: 'm' }, system: '', tools: async () => createTools({ project: () => autumn() } as never), pause: async ms => { waits.push(ms); }, ask: async () => { if (!n++ && !first) return call; throw new Trouble(code); } });
    await assert.rejects(talk.say('x'), trouble(code)); return { n: first ? n : n - 1, waits };
  };
  assert.deepEqual(await go('no-answer', true), { n: 2, waits: [] }); assert.deepEqual(await go('offline', true), { n: 1, waits: [] });
  assert.deepEqual(await go('offline', false), { n: 4, waits: [2000, 6000, 15000] }); assert.deepEqual(await go('server', true), { n: 4, waits: [2000, 6000, 15000] });
});
test('it asks before it adds a ready block, and the words before the instructions have not grown much', () => {
  assert.match(SYSTEM, /when a ready block of the app fits \(find calls it "Building block"\), do all the rest first, then say in one sentence what the block does and ask if they want it\. Add it after their yes\./);
  assert.match(SYSTEM, /\(a recipe needs no question\)/); assert.ok(SYSTEM.length - INSTRUCTIONS.length <= 5466, String(SYSTEM.length - INSTRUCTIONS.length));
});
