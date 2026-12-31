// KeyIn in the real app, hidden, with keys sent to its windows: node tests/interactive/key-in.cjs [--no-build]. IX_SHOTS=<folder> keeps pictures.
// Which window Windows really gives the keyboard, a real button box and a real reader need a PC with them: here each key goes to the window that is named.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict');
const { build, launch, killAll, until, wait } = require('./app-driver.cjs');
const began = Date.now(), tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'ix-keys-'))), at = (...p) => path.join(tmp, ...p), profile = at('profile'), dir = at('Room');
const json = f => JSON.parse(fs.readFileSync(f, 'utf8'));
let a = null, done = 0;
async function step(name, f) { const t = Date.now(); try { await f(); } catch (e) { e.message = `${name}: ${e.message}`; if (a) { await a.shot(process.env.IX_SHOTS && path.join(process.env.IX_SHOTS, 'FAILED.png')).catch(() => {}); console.error(a.errors, a.log(), JSON.stringify(seen())); } throw e; } done++; console.log(`ok  ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)`); }

/** What the piece holds, as it is kept for a crash, every other second. */
const seen = () => { try { const p = JSON.parse(json(path.join(profile, 'recovery/visit.json')).visit).play; const pad = p.frame.last['0/pad'], midi = p.frame.last['0/midi'];
  return { taps: p.visit.channels.taps, down: p.frame.last['0/key']?.Down, pad: pad?.Down, value: pad?.Value, midi: midi?.Down, hard: midi && Math.round(midi.Value * 127), text: p.frame.last['0/scan']?.Text, t: p.frame.t }; } catch { return {}; } };
/** What is kept from a moment after now: the file must be written later than what was done. A save that is half written is read again. */
async function kept() { const since = Date.now() + 250; return until('the visit is kept again', () => { let s; try { s = fs.statSync(path.join(profile, 'recovery/visit.json')).mtimeMs > since && seen(); } catch { return false; } return s && s.t !== undefined && s; }, 9000); }
const holds = async (want, what) => assert.deepEqual(pick(await kept(), Object.keys(want)), want, what ?? JSON.stringify(want));
const pick = (o, keys) => Object.fromEntries(keys.map(k => [k, o[k]]));
const WIN = 'electron.BrowserWindow.getAllWindows().find(w => w.webContents.getURL() === "app://table/")';
const pressed = () => a.page.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent === 'Try keys')?.getAttribute('aria-pressed') ?? null);
/** Nothing has the focus that somebody could type into. */
const away = () => a.page.evaluate(() => document.activeElement?.blur());
const node = id => `.cv .n[data-n="${id}"] > .h`;
const choose = async id => { await a.near(id); await a.page.mouse.click(...await a.center(`${node(id)} .nm`)); await a.see('.insp [aria-label="Key"]'); };
/** A key of the keyboard in the window of the table, the way that the system gives it: what a debugger sends to a page goes past the main process. */
const room = (type, ...keys) => a.main.run(`(${JSON.stringify(keys)}.forEach(k => electron.webContents.getAllWebContents().find(c => c.getURL() === "app://table/").sendInputEvent({ type: '${type}', keyCode: k })), true)`);
const tap = async key => { await room('keyDown', key); await room('keyUp', key); };
/** A gamepad that is not there: the page is told of it instead of by the system. `null`: none. */
const fakePad = () => a.page.evaluate(() => { window.pad = null; navigator.getGamepads = () => [window.pad && { index: 0, id: 'made up', connected: true, axes: window.pad.axes ?? [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: !!window.pad.down?.includes(i), value: window.pad.down?.includes(i) ? 1 : 0 })) }]; });
const hold = (down, axes) => a.page.evaluate((d, x) => { window.pad = d === null ? null : { down: d, ...(x && { axes: x }) }; }, down, axes ?? null);
/** MIDI devices that are not there, in place of those of the system: `plug`, `unplug`, and `send` a message of the first one. */
const fakeMidi = () => a.page.evaluate(() => {
  const inputs = new Map(), access = Object.assign(new EventTarget(), { inputs });
  const device = () => Object.assign(new EventTarget(), { id: 'made up', state: 'connected', open: async () => {}, close: async () => {} });
  window.midi = { asked: 0, plug() { inputs.set('made up', device()); access.dispatchEvent(new Event('statechange')); }, unplug() { inputs.clear(); access.dispatchEvent(new Event('statechange')); },
    send(data) { const d = inputs.get('made up'), e = new Event('midimessage'); e.data = new Uint8Array(data); d.dispatchEvent(e); } };
  Object.defineProperty(navigator, 'requestMIDIAccess', { configurable: true, value: async o => { if (o?.sysex !== false) throw new Error('system messages'); window.midi.asked++; return access; } });
});
const midi = (what, data) => a.page.evaluate((w, d) => window.midi[w](d), what, data ?? null);
const stored = () => a.page.evaluate(() => document.querySelector('.insp input[aria-label="Key"]').value);

(async () => {
  if (!process.argv.includes('--no-build')) build();
  a = await launch(profile); await a.button('Open the example'); await a.titled(/^Autumn table - /); await a.folder(dir); await a.menu('saveAs'); await until('saved', () => fs.existsSync(path.join(dir, 'project.json'))); await a.titled(/^Room - /); await a.close(); await a.end();
  { const f = path.join(dir, 'project.json'), p = json(f), g = p.root, add = [{ channel: 'taps', add: 1 }]; p.name = 'Room';
    const cf = path.join(dir, 'channels.json'), c = json(cf), all = c.channels ?? c; all.taps = { ...all.score, name: 'test/taps', start: 0 }; fs.writeFileSync(cf, JSON.stringify(c));
    g.nodes.key = { use: 'artlux/key-in@1', at: [0, 1200], set: { Key: 'Space' } }; g.nodes.scan = { use: 'artlux/key-in@1', at: [0, 1600], set: { Source: 'Reader' } };
    g.nodes.pad = { use: 'artlux/key-in@1', at: [0, 2000], set: { Source: 'Gamepad' } };
    g.nodes.midi = { use: 'artlux/key-in@1', at: [0, 2400], set: { Source: 'MIDI' } };
    g.nodes.counts = { use: 'automata', at: [480, 1200], machine: { first: 'none', states: { none: { name: 'None', at: [0, 0] }, a: { name: 'A', at: [200, 0], sets: add }, b: { name: 'B', at: [400, 0], sets: add } }, arrows: [['c1', 'none', 'a'], ['c2', 'a', 'b'], ['c3', 'b', 'a']].map(([id, from, to]) => ({ id, from, to, when: { word: 'tap' } })) } };
    g.wires.push({ from: ['key', 'Pressed'], to: ['counts', 'tap'] }); fs.writeFileSync(f, JSON.stringify(p)); }
  a = await launch(profile, [dir]); await a.titled(/^Room - /); await a.lean(); await a.see(node('key'));
  const k = a.page.keyboard;

  await step('in the editor a key plays nothing until Try keys is on', async () => {
    assert.equal(await pressed(), 'false'); await away(); await k.down('Space'); await holds({ taps: 0, down: false }); await k.up('Space');
  });
  await step('with Try keys a key plays: one Pressed however long it is held, and Ctrl keeps a key from the piece', async () => {
    await a.button('Try keys'); assert.equal(await pressed(), 'true'); await k.down('Space'); await k.down('Space'); await holds({ taps: 1, down: true }); assert.equal(await pressed(), 'true', 'the key did not press the button that has the focus'); await k.up('Space'); await holds({ taps: 1, down: false }); assert.equal(await pressed(), 'true', 'nor did letting go');
    await away(); await k.down('Control'); await k.press('Space'); await k.up('Control'); await holds({ taps: 1, down: false });
  });
  await step('typing in a field presses nothing', async () => {
    await choose('key'); await a.page.click('.insp input[aria-label="Key"]'); assert.equal(await pressed(), 'true', 'Try keys is on, and yet:'); await k.down('Space'); await holds({ taps: 1, down: false }); await k.up('Space'); await k.press('Escape');
    assert.equal(await pressed(), 'false', 'Escape ends Try keys, also from a field'); await away(); await k.press('Space'); await holds({ taps: 1 });
  });
  await step('a key is chosen by pressing it, stored by its place; Escape leaves it; the name can be written', async () => {
    await choose('key'); await a.button('Choose'); await k.press('Escape'); assert.equal(await stored(), 'Space'); assert.equal(await a.has('.insp [aria-label="Key"]'), true, 'the node stays chosen');
    await a.button('Choose'); await k.down('Control'); await k.up('Control'); await k.press('KeyQ'); await until('its place', async () => await stored() === 'KeyQ');
    await a.button('Choose'); await k.press('Space'); await until('Space again, and the button was not pressed by it', async () => await stored() === 'Space'); await wait(200); assert.equal(await a.page.evaluate(() => [...document.querySelectorAll('.insp button')].some(b => b.textContent === 'Press it')), false);
    const f = '.insp input[aria-label="Key"]'; await a.page.click(f, { count: 3 }); await k.type('q'); await k.press('Enter'); await until('written', async () => await stored() === 'q'); await a.page.click(f, { count: 3 }); await k.type('Space'); await k.press('Enter'); await until('Space', async () => await stored() === 'Space'); await away();
  });
  await step('a window that loses the keyboard lets all go, and the node says so', async () => {
    await a.button('Try keys'); await away(); await k.down('Space'); await holds({ taps: 2, down: true });
    await a.main.run('(electron.app.emit("browser-window-blur", {}, electron.BrowserWindow.getAllWindows()[0]), true)'); await holds({ taps: 2, down: false });
    await until('said', () => a.page.evaluate(() => document.body.innerHTML.includes('Another program has the keyboard')));
    await a.main.run('(electron.app.emit("browser-window-focus", {}, electron.BrowserWindow.getAllWindows()[0]), true)'); await k.up('Space'); await holds({ taps: 2, down: false });
    await until('said no longer', () => a.page.evaluate(() => !document.body.innerHTML.includes('Another program has the keyboard')));
    await a.button('Try keys'); assert.equal(await pressed(), 'false');
  });
  await step('a finger on the table in the window does not take the keys elsewhere', async () => {
    await a.button('Outputs'); await a.see('[data-output="table"] .glass'); const click = async () => a.page.mouse.click(...await a.center('[data-output="table"] .glass iframe'));
    await click(); await away(); await k.down('Space'); await holds({ taps: 2, down: false }, 'Try keys is off'); await k.up('Space');
    await a.button('Try keys'); await click(); await away(); await k.down('Space'); await holds({ taps: 3, down: true }); await k.up('Space'); await holds({ down: false }); await k.press('Escape'); await until('Escape ends it', async () => await pressed() === 'false');
  });
  await step('the window of the table in the room: keys count without Try keys', async () => {
    await a.page.evaluate(() => document.querySelector('[data-output="table"] [aria-label="A window of its own"]').click());
    await until('its page', () => a.main.run(`!!${WIN} && !${WIN}.webContents.isLoading()`)); await wait(500);
    await room('keyDown', 'Space'); await holds({ taps: 4, down: true }); await room('keyUp', 'Space'); await holds({ taps: 4, down: false });
  });
  await step('a reader: fast letters and Enter are a code, slow typing is none', async () => {
    for (const c of '4711x') await tap(c); await tap('Return'); await holds({ text: '4711x' });
    for (const c of 'ab') { await tap(c); await wait(120); } await tap('Return'); await holds({ text: '4711x' });
    // The code is the value of its node, as any other: so the copy of the visit for a crash holds it, and nothing else may.
    const all = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? all(path.join(d, e.name)) : [path.join(d, e.name)]));
    const with_ = [...all(profile), ...all(dir)].filter(f => { try { return fs.readFileSync(f).includes('4711x'); } catch { return false; } }).map(f => path.relative(tmp, f).replace(/\\/g, '/'));
    console.log(`    holds the code: ${with_.join(', ') || 'no file'}`); assert.deepEqual(with_.filter(f => !f.startsWith('profile/recovery/')), []); assert.equal(a.log().includes('4711'), false, 'the log of the app');
  });
  await step('a key that is held does not stick at the end of a visit', async () => {
    await room('keyDown', 'Space'); await holds({ taps: 5, down: true }); await a.button('New visit'); await holds({ taps: 0, down: true }, 'still held: Down, and no Pressed'); await room('keyUp', 'Space'); await holds({ taps: 0, down: false });
  });
  await step('a gamepad: no Try keys, chosen by pressing it, a stick with its value, gone behind another program', async () => {
    await fakePad(); await a.button('Canvas'); await choose('pad'); await a.see('.insp input[aria-label="Key"]');
    await a.button('Choose'); await hold([]); await wait(200); await hold([2]); await until('the button that was pressed', async () => await stored() === 'Button 3'); await holds({ pad: true, value: 1 });
    await hold([]); await holds({ pad: false, value: 0 });
    await a.button('Choose'); await hold([], [0.1, 0, 0, 0]); await wait(200); assert.equal(await stored(), 'Button 3', 'a worn stick chooses nothing'); await hold([], [0.9, 0, 0, 0]); await until('the stick', async () => await stored() === 'Stick 1 X'); await holds({ pad: true, value: 0.87 });
    await a.main.run('(electron.app.emit("browser-window-blur", {}, electron.BrowserWindow.getAllWindows()[0]), true)'); await holds({ pad: false, value: 0 }); await until('said', () => a.page.evaluate(() => document.body.innerHTML.includes('Another program is in front')));
    await a.main.run('(electron.app.emit("browser-window-focus", {}, electron.BrowserWindow.getAllWindows()[0]), true)'); await holds({ pad: true, value: 0.87 });
    await hold(null); await holds({ pad: false, value: 0 }); await until('none is there', () => a.page.evaluate(() => document.body.innerHTML.includes('No gamepad yet')));
  });
  await step('MIDI: its system messages refused, a note chosen by striking it, a knob that stays, on behind another program, unplugged', async () => {
    // The page of the app cannot ask for them, and in a test the door gives no device at all.
    assert.equal(await a.page.evaluate(() => navigator.requestMIDIAccess({ sysex: true }).then(() => 'given', e => e.message)), 'System messages of MIDI are refused.');
    assert.equal(await a.page.evaluate(() => navigator.requestMIDIAccess().then(() => 'given', e => e.name)), 'NotAllowedError');
    await fakeMidi(); await choose('midi');
    // The node was there before the made-up devices: its Source once away and back, so they are asked for anew.
    const source = v => a.page.select('.insp select[aria-label="Source"]', v);
    await source('Keyboard'); await wait(1500); await source('MIDI'); await until('asked', () => a.page.evaluate(() => window.midi.asked > 0));
    await midi('plug'); await a.button('Choose'); await wait(200); await midi('send', [0x93, 60, 100]); await until('the note', async () => await stored() === 'Note 60'); await midi('send', [0x93, 60, 0]); await holds({ midi: false, hard: 0 });
    await midi('send', [0x90, 60, 90]); await holds({ midi: true, hard: 90 });
    await a.main.run('(electron.app.emit("browser-window-blur", {}, electron.BrowserWindow.getAllWindows()[0]), true)'); await midi('send', [0x80, 60, 0]); await holds({ midi: false, hard: 0 }); await midi('send', [0x90, 60, 80]); await holds({ midi: true, hard: 80 });
    await a.main.run('(electron.app.emit("browser-window-focus", {}, electron.BrowserWindow.getAllWindows()[0]), true)');
    await midi('unplug'); await holds({ midi: false, hard: 0 }); await until('none is there', () => a.page.evaluate(() => document.body.innerHTML.includes('No MIDI device is connected'))); await midi('plug');
    await a.button('Choose'); await wait(200); await midi('send', [0xb0, 7, 100]); await until('the knob', async () => await stored() === 'Control 7'); await holds({ midi: true, hard: 100 });
    await a.button('New visit'); await holds({ midi: true, hard: 100 }, 'the knob keeps its place');
  });
  await step('over its help the node is tried with a Try keys of its own, and the piece hears nothing of it', async () => {
    await a.button('Canvas'); await choose('key'); await k.press('F1'); await a.see('.helpbox'); const help = () => a.page.evaluate(() => [...document.querySelectorAll('.helpbox .help-head button')].find(b => b.textContent === 'Try keys')?.getAttribute('aria-pressed') ?? null);
    assert.equal(await help(), 'false'); await a.page.click('.helpbox .help-head ::-p-text(Try keys)'); assert.equal(await help(), 'true'); await away(); const down = () => a.text('.helpbox .n[data-n="key"] [data-pin="Down"] .v'); assert.equal(await down(), 'off'); await k.down('Space'); await until('the node of the help hears it', async () => await down() === 'on'); await holds({ taps: 0, down: false }, 'and the piece does not'); await k.up('Space'); await until('up', async () => await down() === 'off'); await a.shot(process.env.IX_SHOTS && path.join(process.env.IX_SHOTS, 'help.png'));
    await k.press('Escape'); assert.equal(await help(), 'false', 'the first Escape ends Try keys'); await a.button('All help'); assert.equal(await a.has('.helpbox'), true);
    await a.page.keyboard.press('Escape'); await until('closed', async () => !(await a.has('.helpbox')));
  });
  assert.deepEqual(a.errors, []);
  await a.shot(process.env.IX_SHOTS && path.join(process.env.IX_SHOTS, 'end.png')); await a.close(); await a.button('Do not save'); await a.end();

  // Two projects of a show, each with a button that asks for the next one.
  const show = at('Show'), own = at('show-profile'), place = { open: true, as: 'window', x: 40, y: 40, width: 480, height: 270 };
  for (const name of ['One', 'Two']) {
    const to = path.join(show, 'projects', name); fs.cpSync(dir, to, { recursive: true });
    const f = path.join(to, 'project.json'), p = json(f); p.name = name; p.root.nodes.show = { use: 'artlux/show@1', at: [800, 1200] }; p.root.wires.push({ from: ['key', 'Pressed'], to: ['show', 'Next'] }); fs.writeFileSync(f, JSON.stringify(p));
  }
  fs.writeFileSync(path.join(show, 'show.json'), JSON.stringify({ format: 1, name: 'Room', rows: ['One', 'Two'].map((name, i) => ({ id: `row${i + 1}`, project: `projects/${name}`, stays: { for: 'hand' } })), hours: [], after: 'again', polite: 0, fade: 0.1 }));
  fs.mkdirSync(own); fs.writeFileSync(path.join(own, 'state.json'), JSON.stringify({ rooms: Object.fromEntries(['One', 'Two'].map(name => [path.join(show, 'projects', name), { table: place }])) })); fs.writeFileSync(path.join(own, 'show.json'), JSON.stringify({ dir: show }));
  a = await launch(own);
  await step('in a show the keys count, in the window of the app and on the table', async () => {
    const changes = () => [...a.log().matchAll(/^\[show\] projects\/(\w+): ready/gm)].map(m => m[1]), ask = what => a.page.evaluate(x => window.ix.show({ do: 'ask', ask: x }), what);
    await until('the show is there', () => a.page.evaluate(() => !!window.ix)); await wait(500); assert.deepEqual(await ask({ do: 'start' }), { ok: true });
    await until('the first one plays', () => changes().length === 1, 40000); await wait(2000); await a.page.evaluate(() => document.activeElement?.blur());
    await a.page.keyboard.press('Space'); await until('the next one, from the window of the app', () => changes().at(-1) === 'Two' && changes().length === 2, 40000); await wait(2000);
    await tap('Space'); await until('and the next, from the table', () => changes().length === 3, 40000); assert.equal(changes().at(-1), 'One');
    assert.deepEqual(await ask({ do: 'stop' }), { ok: true }); await wait(500); assert.deepEqual(a.errors, []);
  });
  await a.close(); await a.end();
  console.log(`${done} steps, ${((Date.now() - began) / 1000).toFixed(0)} s`);
})().catch(e => { console.error(e); process.exitCode = 1; }).finally(async () => { await killAll(); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); });
