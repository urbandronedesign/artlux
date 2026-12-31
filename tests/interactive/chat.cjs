// The chat in the real app, hidden: a person with the mouse on one side, a model that says what the test wants on the other, on this PC only. node tests/interactive/chat.cjs [--no-build]
// IX_SHOTS=<folder> keeps pictures.
process.env.IX_OUT ??= 'dist/interactive-test-chat';
const dgram = require('node:dgram'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict');
const { build, launch, killAll, until, wait } = require('./app-driver.cjs');
const tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'ix-chat-app-'))), profile = path.join(tmp, 'profile'), kept = path.join(profile, 'chat.json'), KEY = 'sk-walk-secret-55';
let ears = 0, bell = null;
/** The false model says on this PC that it is there, as a LlmOnLan does. */
const ring = () => { hush(); const s = dgram.createSocket('udp4'), text = JSON.stringify({ v: 1, name: 'Class A6000 PRO', proxyPort: Number(new URL(near.url).port), models: [{ id: 'class-model', underlying: 'Real one' }, { id: 'class-large' }], capacity: { slots: 2, busy: 0, queued: 0 }, healthy: true, services: { image: { key: 'sk-of-another' } } }), tell = () => s.send(text, ears, '127.0.0.1'), t = setInterval(tell, 500); tell(); bell = () => { clearInterval(t); s.close(); }; }, hush = () => { bell?.(); bell = null; }, freePort = () => new Promise(ok => { const s = dgram.createSocket('udp4').bind(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); }); });
/** Who answers: the line at the top while there is something to say about it, and else the name in the bar. */
const who = () => a.page.evaluate(() => document.querySelector('.chat .who')?.textContent ?? document.querySelector('.chat .mo')?.title ?? null), on = () => until('connected', async () => /^Connected to Class A6000 PRO|^Real one, Class A6000 PRO\./.test(await who() ?? ''));
const setup = async () => { if (await a.has('.chat .which')) await a.page.click('.chat .which'); else { await a.page.click('.chat .mo'); await a.see('.chat .models'); await a.page.click('.chat .models .more'); } await a.see('.chat .setup'); };
let a = null, done = 0, near = null, claude = null, quiet = null, self = null, next = [];
const ok = async () => { await until('awake', () => a.page.evaluate(() => [...document.querySelectorAll('.chat .setup button')].some(b => b.textContent === 'OK, begin' && !b.disabled))); await a.button('OK, begin'); };
const shot = name => a.shot(process.env.IX_SHOTS && path.join(process.env.IX_SHOTS, `chat-${name}.png`));
async function step(name, f) { const t = Date.now(); try { await f(); } catch (e) { e.message = `${name}: ${e.message}`; if (a) { await Promise.race([shot('FAILED').catch(() => {}), wait(2000)]); console.error(await a.text('.chat').catch(() => ''), a.errors, a.log().slice(-3000)); } throw e; } done++; console.log(`ok ${name} (${Date.now() - t} ms)`); }
const edit = (why, ...edits) => ({ calls: [{ name: 'edit', args: { why, edits } }] }), logic = { graph: 'root', node: 'logic' };
const QUIZ = edit('A quiz at the end', { do: 'addBlock', name: 'Quiz', play: true }, { do: 'addArrow', machine: logic, arrow: { id: 'toquiz', from: 'day', to: 'quiz_2', when: { after: 30000 } } }, { do: 'addArrow', machine: logic, arrow: { id: 'back', from: 'quiz_2', to: 'rest', when: { block: 'finished' } } });
const say = async (text, ...answers) => { next = answers; await a.see('.chat textarea'); await a.page.click('.chat textarea'); await a.page.keyboard.type(text); await a.page.keyboard.press('Enter'); /* Then it is busy, and only the end of it is the end. */ await wait(150); }, still = (ms = 8000) => until('the end of the answer', async () => !(await a.has('.chat .stop')) && !next.length, ms);
const awake = () => until('the buttons are awake', () => a.page.evaluate(() => { const b = [...document.querySelectorAll('.chat .card .row button')]; return b.length > 1 && b.every(x => !x.disabled); }));
const nodes = () => a.page.evaluate(() => [...document.querySelectorAll('.cv [data-n]')].map(e => e.dataset.n).sort()), lines = sel => a.page.evaluate(s => [...document.querySelectorAll(`.chat ${s}`)].map(e => e.textContent), sel);

(async () => {
  const { falseModel } = await import('../../packages/ix-chat/test/false-model.ts'), answer = () => next.shift() ?? { text: 'Nothing more.' };
  near = await falseModel(answer, { models: ['class-model', 'class-large'] }); claude = await falseModel(answer, { key: KEY });
  ears = await freePort(); process.env.ARTLUX_IX_EARS = String(ears); process.env.ARTLUX_IX_LLM = near.url; quiet = await falseModel(answer, { models: ['assistant'] }); self = require('node:http').createServer((q, r) => r.end(JSON.stringify({ v: 1, name: 'Quiet room', proxyPort: Number(new URL(quiet.url).port), models: [{ id: 'assistant', underlying: 'Silent one' }], healthy: true }))); await new Promise(ok => self.listen(0, '127.0.0.1', ok)); process.env.ARTLUX_IX_SELF = String(self.address().port); process.env.ARTLUX_IX_CLAUDE = claude.url;
  if (!process.argv.includes('--no-build')) build();
  // A show with two projects: the next start opens the one of last time.
  const { saveProject } = await import('../../packages/ix-project/src/index.ts'), { newShow } = await import('../../packages/ix-show/src/index.ts'), showDir = path.join(tmp, 'Tour'), put = (f, t) => { const p = path.join(showDir, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, t); };
  for (const n of ['Sea', 'Forest']) for (const [f, t] of Object.entries(saveProject({ format: 1, name: n, channels: {}, blocks: {}, pucks: {}, room: { format: 1, outputs: {} }, root: { nodes: {}, wires: [] } }))) put(`projects/${n}/${f}`, t);
  put('show.json', JSON.stringify(newShow('Tour'))); fs.mkdirSync(profile, { recursive: true }); fs.writeFileSync(path.join(profile, 'show.json'), JSON.stringify({ dir: showDir })); const plan = () => JSON.parse(fs.readFileSync(path.join(showDir, 'show.json'), 'utf8'));
  a = await launch(profile);
  let before;
  await step('the button stands in the bar, and nobody is asked before one wants it', async () => {
    await a.see('.start'); await a.menu('example'); await a.see('.chat-bt'); await a.lean(); before = await nodes(); assert.equal(await a.has('.chat'), false); await shot('closed'); ring(); await wait(600); assert.equal(near.heads.length + claude.heads.length, 0); hush();
    await a.page.click('.chat-bt'); await a.see('.chat textarea'); assert.match(await who(), /^Looks for a machine/); await a.page.click('.chat textarea'); await a.page.keyboard.type('typed too early'); await a.page.keyboard.press('Enter'); await wait(200); assert.equal(await a.page.evaluate(() => document.querySelector('.chat textarea').value), 'typed too early'); await shot('looking');
  });
  await step('the machine comes: connected by itself, and what leaves this PC is said, with an OK, before the first word', async () => {
    const t = Date.now(); ring(); await on(); console.log(`    ${Date.now() - t} ms`); await a.see('.chat .setup'); assert.match(await a.text('.chat .setup'), /What leaves this PC[^]*go to Class A6000 PRO \(in this network\)[^]*Small pictures/); assert.equal(near.asked.length, 0); await wait(200); await shot('farm-notice'); await ok(); await a.see('.chat textarea'); assert.ok(!(await a.page.content()).includes('sk-of-another')); await a.page.click('.chat textarea', { count: 3 }); await a.page.keyboard.press('Backspace'); await wait(100); await shot('empty');
    await setup(); await wait(200); await shot('change'); await a.page.click('.chat .which'); await a.see('.chat textarea');
  });
  await step('a wish: the words stream in, the proposal has four lines at most, and the piece is not changed', async () => {
    await say('Add a quiz at the end', { text: 'I look at your piece first. ', calls: [{ name: 'look', args: {} }] }, { calls: [{ name: 'find', args: { words: 'quiz' } }] }, QUIZ, { text: 'I put a **Quiz** after the film. The questions are mine: please read them.', slow: 60 }, { calls: [{ name: 'see', args: { script: [{ wait: 2 }, { look: true }, { go: 'root/logic/quiz_2' }, { wait: 2 }] } }] }, { text: 'I put a **Quiz** after the film. The questions are mine: please read them.', slow: 60 });
    await a.see('.chat .card'); await a.see('.chat .stop'); await still(100_000); await wait(200); const card = await lines('.card li'); console.log('   ', await lines('.card h3'), card); assert.ok(card.length >= 1 && card.length <= 3); assert.equal(await a.has('.assistant-line'), false, 'only in one place');
    assert.match((await lines('.model')).at(-1), /I put a Quiz after the film/); assert.equal((await lines('.model')).filter(t => /I put a Quiz/.test(t)).length, 1, 'said once');
    const eyes = near.asked.flatMap(q => q.messages).filter(m => Array.isArray(m.content)).flatMap(m => m.content).findLast(c => c.type === 'image_url'); assert.ok(eyes, `the model has seen it: ${near.asked.at(-1).messages.at(-1).content}`); if (process.env.IX_SHOTS) { fs.writeFileSync(path.join(process.env.IX_SHOTS, 'chat-what-the-model-sees.png'), Buffer.from(eyes.image_url.url.split(',')[1], 'base64')); console.log(near.asked.at(-1).messages.findLast(m => m.role === 'tool').content.slice(-900)); } assert.equal(await a.enabled('undo'), false, 'the document knows nothing of it'); await shot('proposal');
  });
  await step('Try it: it plays here, with a visit of its own; the piece and its undo stay as they are', async () => {
    await awake(); await a.button('Try it'); await a.see('.trying-line'); await wait(1000); const [x, y] = await a.center('.trying-line'); assert.ok(x > 300 && y > 600);
    // The table of the trial, and not that of the piece: the puck lies down on this one only.
    const puck = await a.page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Puck 1'); b?.click(); return !!b; }); assert.ok(puck); await wait(2500); await shot('try'); assert.equal(await a.enabled('undo'), false);
    await a.page.click('.trying-line button'); await until('it ended', async () => !(await a.has('.trying-line')));
  });
  await step('Accept is one step, and Undo takes it back', async () => {
    await awake(); await a.button('Accept'); await until('taken', () => a.enabled('undo')); await until('said', async () => /Accepted/.test((await lines('.done')).at(-1) ?? '')); await wait(400); await shot('accepted'); const after = await nodes(); assert.notDeepEqual(after, before);
    await a.menu('undo'); await until('back', async () => JSON.stringify(await nodes()) === JSON.stringify(before)); await until('one step', async () => !(await a.enabled('undo')) && await a.enabled('redo'));
  });
  await step('"change it like this", and No', async () => {
    const wave = n => edit(`Waves, number ${n}`, { do: 'addNode', graph: 'root', id: `wave${n}`, node: { use: 'artlux/lfo@1', name: `Wave ${n}` } });
    await say('waves', wave(1), { text: 'Waves.' }); await a.see('.chat .card'); await still(); await say('two of them', wave(2), { text: 'So.' }); await until('the better one', async () => /number 2/.test(await a.text('.chat .card h3') ?? '')); await still(); assert.match((await lines('.done')).at(-1), /number 1No longer there/); assert.match(JSON.stringify(near.asked.at(-1).messages), /person accepted/);
    await awake(); await a.button('No'); await until('gone', async () => !(await a.has('.chat .card')) && /Not taken/.test((await lines('.done')).at(-1))); assert.deepEqual(await nodes(), before);
  });
  await step('a list of projects: the days are shown, Accept writes the show, and it does not start', async () => {
    const hours = [{ time: '10:00', to: '12:00', days: 'Monday to Friday', start: 'Sea' }, { time: '12:00', to: '18:00', days: 'Monday to Friday', start: 'Forest' }];
    await say('Monday to Friday: Sea 10 to 12, Forest 12 to 18', { calls: [{ name: 'show', args: {} }] }, { calls: [{ name: 'propose_show', args: { why: 'Two projects a day', hours, left_out: [] } }] }, { text: 'Sea in the morning, then Forest.' }); await a.see('.chat .card .days'); await still(); await wait(200); console.log('   ', await lines('.days li')); assert.equal(plan().hours.length, 0); await shot('schedule');
    await a.button('Accept'); await until('taken', () => plan().hours.length > 0); await until('said', async () => /Undo in the tab Show/.test((await lines('.done')).at(-1) ?? '')); assert.deepEqual(plan().rows.map(r => r.project), ['projects/Sea', 'projects/Forest']); assert.equal(await a.enabled('undo'), false, 'the piece knows nothing of it'); await shot('schedule-taken');
  });
  await step('Stop works at once, and a fault is said in words', async () => {
    await say('talk', { text: 'one two three four five six seven eight nine ten '.repeat(20), slow: 40 }); await until('words', async () => /three/.test((await lines('.model')).at(-1) ?? '')); const t = Date.now(); await a.button('Stop'); await until('stopped', async () => (await lines('.did')).at(-1) === 'Stopped.'); assert.ok(Date.now() - t < 1500); await until('the model is let go', () => near.open === 0);
    await say('again', { status: 400, body: '{"error":{"message":"class-model does not support tools"}}' }); await until('said', async () => /cannot use tools/.test((await lines('.bad')).at(-1) ?? '')); await say('again', { status: 503 }); await until('said', async () => /too much to do/.test((await lines('.bad')).at(-1) ?? '')); await shot('faults');
  });
  await step('another model in the middle of the talk: one list of all machines, by mouse and by keys, and the last messages go along', async () => {
    const two = await falseModel(answer, { models: ['class-model'] }), s = dgram.createSocket('udp4'), t = setInterval(() => s.send(JSON.stringify({ v: 1, name: 'Second room', proxyPort: Number(new URL(two.url).port), models: [{ id: 'class-model', underlying: 'Other one' }], capacity: { slots: 1, busy: 1, queued: 2 }, backend: { contextPerSlot: 131072 }, healthy: true }), ears, '127.0.0.1'), 300);
    try {
      await wait(1000); await a.page.click('.chat .mo'); await a.see('.chat .models'); const all = await lines('.models .it'); console.log('   ', all); assert.deepEqual(all.slice(0, 5), ['AutomaticConnects by itself in this network', 'Real onefree', 'class-largefree', 'Other one2 waitinglong memory', 'Claudewants your key']); await shot('models');
      await a.page.keyboard.press('Escape'); assert.equal(await a.has('.chat .models'), false); await a.page.keyboard.press('Enter'); await a.see('.chat .models'); for (let i = 0; i < 9 && !/Other one/.test(await a.page.evaluate(() => document.activeElement.textContent)); i++) await a.page.keyboard.press('ArrowDown'); await a.page.keyboard.press('Enter');
      await a.see('.chat .setup'); assert.match(await a.text('.chat .setup'), /last messages of this talk go there too/); assert.equal(two.asked.length, 0); await shot('other-model'); await ok(); await say('go on', { text: 'I go on.' }); await until('an answer', async () => /I go on/.test((await lines('.model')).at(-1))); await still();
      assert.match(JSON.stringify(two.asked[0].messages), /Person: again/); assert.ok((await lines('.did')).some(t => /Other one answers from here. It has read/.test(t) || /Second room answers from here. It has read/.test(t)), JSON.stringify(await lines('.did')));
      await a.page.click('.chat .mo'); await a.see('.chat .models'); await a.page.evaluate(() => [...document.querySelectorAll('.chat .models .it')].find(b => /Real one/.test(b.textContent)).click()); await on(); await until('the chat', () => a.has('.chat textarea'));
    } finally { clearInterval(t); s.close(); two.stop(); }
  });
  await step('the machine goes away and comes back: said calmly, and the talk and the typed words stay', async () => {
    const n = (await lines('.lines > *')).length; near.stop(); await say('are you there'); await until('said', async () => /is not there now/.test(await who())); await a.page.click('.chat textarea'); await a.page.keyboard.type('still here'); await wait(200); await shot('away');
    near = await falseModel(answer, { models: ['class-model', 'class-large'] }); ring(); await on(); /* Another address: it may be another machine. */ await a.see('.chat .setup'); assert.match(await a.text('.chat .setup'), /What you said before does not go there/); assert.equal(near.asked.length, 0); await shot('other-address'); await ok(); await a.see('.chat textarea'); assert.ok((await lines('.lines > *')).length > n); next = [{ text: 'I am back.' }]; await a.page.click('.chat textarea'); await a.page.keyboard.press('Enter'); await until('an answer', async () => /I am back/.test((await lines('.model')).at(-1))); assert.match(JSON.stringify(near.asked.at(-1).messages), /still here/); assert.doesNotMatch(JSON.stringify(near.asked.at(-1).messages), /Add a quiz/); await still();
  });
  await step('Claude: a wrong key is said, the right one is sealed, and never seen again', async () => {
    await setup(); const type = async k => { const f = await a.page.$('.chat input[aria-label="Key"]'); await f.click({ count: 3 }); await a.page.keyboard.type(k); await a.page.keyboard.press('Enter'); };
    await type('sk-wrong'); await until('said', async () => /The key is wrong/.test(await a.text('.chat .setup .bad') ?? '')); await shot('wrong-key'); await type(KEY); await until('the notice', async () => /Anthropic, on the internet/.test(await a.text('.chat') ?? '')); await wait(200); await shot('claude-notice'); await ok(); await say('hello', { text: 'Hello.' }); await still(); assert.equal(claude.heads.at(-1)['x-api-key'], KEY);
    const file = fs.readFileSync(kept, 'utf8'); assert.ok(!file.includes(KEY) && !file.includes(Buffer.from(KEY).toString('base64'))); assert.ok(!(await a.page.content()).includes(KEY)); assert.ok(!a.log().includes(KEY)); console.log('    sealed:', Object.keys(JSON.parse(file).keys).length === 1);
    assert.ok(!JSON.stringify(near.heads).includes(KEY), 'to nobody else');
  });
  await step('the chat stays while the panel is closed; another project has its own; a new chat is empty', async () => {
    await a.page.click('.chat-bt'); assert.equal(await a.has('.chat'), false); await a.page.click('.chat-bt'); assert.match((await lines('.model')).at(-1), /Hello/); await a.menu('new'); await a.button('With a table'); await until('empty', async () => (await a.text('.project')) === 'Untitled' && (await a.has('.chat .hello')) && !(await a.has('.lib'))); await wait(300); await shot('new');
    await say('here', { text: 'Yes, here.' }); await still(); await a.button('New chat'); await until('empty', () => a.has('.chat .hello'));
  });
  await step('in French: the app says its own words in French too, and the buttons stay', async () => {
    await say("Mets une image sur l'écran, avec un son quand on la touche", { text: 'Je regarde la pièce. ', calls: [{ name: 'look', args: {} }] }, { calls: [{ name: 'write_code', args: { as: 'Shader', name: 'Vague', why: 'Une couleur qui bouge', code: 'void main() { fragColour = vec4(uv, 0.5 + 0.5 * sin(time), 1.0); }' } }] }, { text: 'Une couleur bouge maintenant.' });
    await a.see('.chat .card'); await still(); await awake(); const card = await lines('.card li'); console.log('   ', card, await lines('.did')); assert.ok(card.some(t => /nouveau code dans "?Vague/.test(t)), card.join()); await shot('french');
    await a.button('No'); await until('refused', async () => /Refusé/.test((await lines('.done')).at(-1) ?? '')); await a.button('New chat'); await until('empty', () => a.has('.chat .hello'));
  });
  await step('a new piece gets a beginning and an end, in the same proposal, and one Undo takes all of it back', async () => {
    const wish = 'Put a puck on the table, and one turns the size of the word on the wall with the dial. The puck has a button and a dial.';
    const piece = edit('A word on the wall', { do: 'setOutput', id: 'wall', output: { kind: 'screen', name: 'Wall', width: 1920, height: 1080 } }, { do: 'addNode', id: 't', use: 'artlux/text-2d@1', in: { Text: 'The sea' } }, { do: 'addNode', id: 's', use: 'artlux/renderer-2d@1' }, { do: 'addNode', id: 'w', use: 'artlux/screen@1', set: { Output: 'wall' } }, { do: 'connect', from: 't.Layer', to: 's.Layers' }, { do: 'connect', from: 's.Picture', to: 'w.Picture' }, { do: 'makePuck', name: 'Menu', things: [{ use: 'button', name: 'Go' }, { use: 'dial', name: 'Light', channel: 'light', min: 20, max: 90, start: 50 }] }, { do: 'setInput', id: 't', name: 'Size', input: { channel: 'light' } });
    await say(wish, piece, { text: 'It is ready.' }, { text: 'It is ready, with words for the first visitor.' }); await still(60_000); await wait(300); assert.ok(await a.has('.chat .card'), JSON.stringify(claude.asked.at(-1).messages.at(-1))); console.log('   ', await lines('.card h3'), await lines('.card li')); await shot('beginning');
    assert.match(JSON.stringify(claude.asked.at(-1).messages), /The app has added this to your proposal[^]*Put a puck on the table/, 'the model is told');
    await awake(); await a.button('Accept'); await until('taken', () => a.enabled('undo')); await wait(400); const now = JSON.stringify(await nodes()); await shot('beginning-taken'); assert.match(now, /invitation/i); assert.match(now, /idle/i);
    await a.menu('undo'); await until('all of it is gone', async () => !(await a.enabled('undo'))); assert.doesNotMatch(JSON.stringify(await nodes()), /invitation|idle/i); await a.button('New chat'); await until('empty', () => a.has('.chat .hello'));
  });
  await step('at the next start the model and its key are there, and nobody has been asked', async () => {
    const n = claude.heads.length + near.heads.length; await a.close(); await a.end();
    a = await launch(profile); await a.see('.start'); await a.menu('new'); await a.button('With a table'); await a.see('.chat textarea'); /* It was open. */ assert.match(await who(), /Claude Opus 5\.6/); assert.equal(claude.heads.length + near.heads.length, n); await say('hello', { text: 'Again.' }); await still(); assert.equal(claude.heads.at(-1)['x-api-key'], KEY);
  });
  await step('by itself again, and Off stays off', async () => {
    await setup(); await a.button('Connect by itself again'); await on(); await setup(); await a.button('Turn the chat off'); await until('off', async () => /^The chat is off/.test(await who())); await wait(200); await shot('off'); const n = near.heads.length; await a.close(); await a.end();
    a = await launch(profile); await a.see('.start'); await a.menu('new'); await a.button('With a table'); await a.see('.chat .who'); await wait(1500); assert.match(await who(), /^The chat is off/); assert.equal(near.heads.length, n); await a.button('Turn it on'); await on();
  });
  await step('a machine that is not heard: its IP address is written, and at the next start it is there by itself', async () => {
    hush(); await setup(); const f = await a.page.$('.chat input[aria-label="IP address of the machine"]'); await f.click({ count: 3 }); await a.page.keyboard.type('127.0.0.1'); await wait(200); await shot('address'); await a.button('Connect'); await until('the notice', async () => /go to Quiet room \(in this network\)/.test(await a.text('.chat .setup') ?? '')); assert.equal(quiet.asked.length, 0); await ok(); await say('hello', { text: 'From the quiet room.' }); await still(); assert.match((await lines('.model')).at(-1), /From the quiet room/);
    await setup(); await until('it says so', async () => /asks 127\.0\.0\.1 by itself/.test(await a.text('.chat .setup'))); await shot('address-kept'); await a.close(); await a.end();
    a = await launch(profile); await a.see('.start'); await a.menu('new'); await a.button('With a table'); await until('connected', async () => /Silent one, Quiet room/.test(await who() ?? '')); assert.equal(quiet.asked.length, 1);
    a.errors.length && console.log('errors', a.errors); await a.close(); await a.end();
  });
  console.log(`${done} steps, all right`);
})().catch(e => { console.error(e); process.exitCode = 1; }).finally(async () => { await killAll(); hush(); near?.stop(); claude?.stop(); quiet?.stop(); self?.close(); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); });
