// Devices of the room in the real app, hidden: a made-up board that does what examples/interactive-devices/esp32_websocket does, and a made-up program with OSC. node tests/interactive/talk.cjs [--no-build]. IX_SHOTS=<folder> keeps pictures.
// Only 127.0.0.1 and free ports: a hidden app never opens a port to the network (`wide` in main/index.ts).
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), net = require('node:net'), dgram = require('node:dgram'), assert = require('node:assert/strict'), WebSocket = require('ws');
const { build, launch, killAll, until, wait } = require('./app-driver.cjs');
const tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'ix-talk-'))), dir = path.join(tmp, 'Sensor'), profile = path.join(tmp, 'profile');
let a = null, shots = 0;
const shot = async name => { if (process.env.IX_SHOTS) { fs.mkdirSync(process.env.IX_SHOTS, { recursive: true }); await a.shot(path.join(process.env.IX_SHOTS, `${++shots}-${name}.png`)); } };
async function step(name, f) { const t = Date.now(); try { await f(); } catch (e) { e.message = `${name}: ${e.message}`; await Promise.race([shot('FAILED').catch(() => {}), wait(2000)]); console.error(a?.errors, a?.log().slice(-1500)); throw e; } console.log(`ok  ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)`); }
const freeTcp = () => new Promise(r => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => r(port)); }); });
const udp = () => new Promise(r => { const s = dgram.createSocket('udp4'); s.got = []; s.on('message', m => s.got.push(m)); s.bind(0, '127.0.0.1', () => r(s)); });
/** As the sketch: the library for Arduino names itself so, says `file://`, and comes back every 2 s; here faster. */
function board(port, headers = { Origin: 'file://', 'User-Agent': 'arduino-WebSocket-Client' }) {
  const b = { got: [], there: false, refused: null, value: 0, off: false, say: v => { b.value = v; if (b.there) b.ws.send(JSON.stringify({ distance: v })); }, stop: () => { b.off = true; b.ws.terminate(); } };
  const go = () => { if (b.off) return; b.ws = new WebSocket(`ws://127.0.0.1:${port}/`, 'arduino', { headers }); b.ws.on('open', () => { b.there = true; b.say(b.value); }); b.ws.on('message', m => b.got.push(JSON.parse(String(m)))); b.ws.on('unexpected-response', (_, r) => { b.refused = r.statusCode; b.ws.terminate(); }); b.ws.on('error', () => {}); b.ws.on('close', () => { b.there = false; if (b.refused === null) setTimeout(go, 200); }); };
  go(); return b;
}
const open = async () => { if (!await a.has('.devices .ask')) { await a.page.click('.devices > button'); await a.see('.devices .ask'); } }, words = id => a.text(`.devices [data-device="${id}"]`);
const unfold = async id => { await open(); if (!await a.has(`.devices [data-device="${id}"] .device`)) await a.page.click(`.devices [data-device="${id}"] .one`); await a.see(`.devices [data-device="${id}"] .device`); };
const write = async (sel, text) => { await a.page.click(sel); await a.page.evaluate(s => document.querySelector(s).select(), sel); await a.page.keyboard.type(text); await a.page.keyboard.press('Enter'); };

(async () => {
  if (!process.argv.includes('--no-build')) build();
  const { saveProject, applyEdits } = await import('../../packages/ix-project/src/index.ts'), { libraryPins } = await import('../../packages/ix-contracts/src/index.ts');
  const port = await freeTcp(), osc = await udp(), hear = await udp(), listen = hear.address().port; hear.close();
  const n = (use, x, y, set, more = {}) => ({ use: `artlux/${use}@1`, at: [x, y], ...(set && { set }), ...more }), put = (id, node) => ({ do: 'addNode', graph: 'root', id, node }), wire = (from, to) => ({ do: 'connect', graph: 'root', from, to });
  const r = applyEdits({ format: 1, name: 'Sensor', root: { nodes: {}, wires: [] }, blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: {} } }, [
    { do: 'setOutput', id: 'wall', output: { kind: 'screen', name: 'Wall', width: 1920, height: 1080 } }, { do: 'setDevice', id: 'board', device: { kind: 'websocket', name: 'Board', way: 'in', port } }, { do: 'setDevice', id: 'desk', device: { kind: 'osc', name: 'Desk', host: '127.0.0.1', port: osc.address().port, listen } },
    put('near', n('websocket-receiver', 0, 0, { Device: 'board', Name: 'distance' })), put('high', n('threshold', 230, 0, undefined, { in: { Limit: { value: 50 } } })), put('led', n('websocket-sender', 460, 0, { Device: 'board', Name: 'led' })), put('out', n('osc-sender', 460, 200, { Device: 'desk', Address: '/distance' })), put('fader', n('osc-receiver', 0, 200, { Device: 'desk', Address: '/fader/1' })), put('wall', n('screen', 700, 0, { Output: 'wall' })),
    wire(['near', 'Value'], ['high', 'Value']), wire(['high', 'Above'], ['led', 'Value']), wire(['near', 'Value'], ['out', 'Value'])], libraryPins); assert.ok(r.ok, r.reason);
  for (const [f, t] of Object.entries(saveProject(r.project))) { const to = path.join(dir, f); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, t); }
  // No question goes to an assistant: a new profile, and the chat is off.
  fs.mkdirSync(profile); fs.writeFileSync(path.join(profile, 'chat.json'), '{"off":true,"open":false}');
  const roomBefore = fs.readFileSync(path.join(dir, 'room.json'), 'utf8');
  a = await launch(profile, [dir]); await a.titled(/^Sensor - /); await a.see('.rail'); await a.lean(); await a.button('Outputs'); await a.see('.devices > button');
  /** What stands on a pin, as the canvas shows it. */
  let b;
  await step('nobody is there, and the port is only for this computer', async () => { await unfold('board'); assert.match(await words('board'), /nobody yet/); assert.match(await words('board'), /only this computer/); assert.match(await words('board'), new RegExp(`ws://127\\.0\\.0\\.1:${port}`)); await shot('nobody'); });
  await step('the board connects and is heard, before anything is sent to the room', async () => { b = board(port); await until('it is there', () => b.there); b.say(12.3); await until('its word', async () => /there/.test(await words('board')) && /distance 12\.3/.test(await words('board')) && /0\.\d s ago/.test(await words('board'))); await shot('heard'); await wait(300); assert.deepEqual(b.got, []); });
  await step('Try is off, and says why, until the room is on', async () => assert.deepEqual(await a.page.evaluate(() => { const x = [...document.querySelectorAll('.devices .try button')].at(-1); return [x.disabled, !!x.title]; }), [true, true]));
  await step('with Send to the room the board gets its lamp, and OSC goes out', async () => {
    await a.page.click('.does .send .sw'); await a.see('.send .ask'); await a.button('Send'); await until('the first word', () => b.got.length > 0); assert.deepEqual(b.got, [{ led: false }]);
    b.say(80); await until('the lamp', () => b.got.length > 1); assert.deepEqual(b.got, [{ led: false }, { led: true }]);
    await until('the number by OSC', () => osc.got.some(m => m.length === 20 && m.toString('latin1', 0, 9) === '/distance' && m.readFloatBE(16) === 80));
  });
  await step('Try sends one line, and what a phone says by OSC is heard', async () => {
    await unfold('board'); await a.page.click('.devices .try button'); await until('the line', () => b.got.length > 2); assert.deepEqual(b.got.at(-1), { led: 1 });
    const m = Buffer.alloc(20); m.write('/fader/1', 0, 'latin1'); m.write(',f', 12, 'latin1'); m.writeFloatBE(0.25, 16); osc.send(m, listen, '127.0.0.1'); await unfold('desk'); await until('the fader', async () => /\/fader\/1 0\.25/.test(await words('desk'))); await shot('osc');
  });
  await step('a page of the web is refused, also from this computer', async () => { const w = board(port, { Origin: 'http://127.0.0.1:8000', 'User-Agent': 'Mozilla/5.0' }); await until('a no', () => w.refused !== null); assert.equal(w.refused, 403); w.stop(); });
  await step('the board goes and comes back: it gets the word of now again', async () => { b.ws.terminate(); const n = b.got.length; await until('it is back', () => b.there && b.got.length > n); assert.deepEqual(b.got.at(-1), { led: true }); });
  await step('the network is asked, once, and never stands in the project', async () => {
    await unfold('board'); await a.page.click('.devices .net input'); await a.see('.devices .over-app'); assert.match(await a.text('.devices .over-app'), /network that you trust/); await shot('asked'); await a.button('Open'); await until('it is open', async () => !/only this computer/.test(await words('board'))); await until('the board came back', () => b.there);
    assert.equal(fs.readFileSync(path.join(dir, 'room.json'), 'utf8'), roomBefore); assert.doesNotMatch(await a.title(), /^\*|•/);
  });
  await step('another port is asked again; a wrong one is not taken', async () => {
    const next = await freeTcp(), sel = '.devices [data-device="board"] input[aria-label="Port of this PC"]'; await write(sel, '80'); assert.equal(await a.page.evaluate(s => document.querySelector(s).value, sel), String(port)); await write(sel, String(next)); await until('only this computer again', async () => /only this computer/.test(await words('board')));
    const c = board(next); await until('it hears on the new one', () => c.there); c.stop(); a.menu('undo'); await until('the old port', async () => (await a.page.evaluate(s => document.querySelector(s)?.value, sel)) === String(port)); await until('still allowed', async () => !/only this computer/.test(await words('board')));
  });
  await step('OSC to another PC is asked once: before that nothing goes, also by Try', async () => {
    // A hidden app sends to itself what would go to another PC (`wide`), so nothing leaves this one.
    const at = '.devices [data-device="desk"]', host = `${at} input[aria-label="Address"]`, last = `[...document.querySelectorAll('${at} .try button')].at(-1)`; await unfold('desk'); await write(host, '192.0.2.10'); await until('it asks', async () => /not allowed yet/.test(await words('desk')) && /nothing is sent yet/.test(await words('desk'))); assert.equal(await a.page.evaluate(`${last}.disabled`), true); await wait(300);
    const n = osc.got.length; b.say(70); await wait(600); assert.equal(osc.got.length, n); await unfold('desk');
    await a.page.evaluate(s => [...document.querySelectorAll(`${s} .net`)].find(x => /Send to it/.test(x.textContent)).querySelector('input').click(), at);
    await a.see('.devices .over-app'); assert.match(await a.text('.devices .over-app'), /sends to 192\.0\.2\.10.*Do you know/); await shot('osc-asked'); await a.button('Allow'); await until('it goes', () => osc.got.length > n); await until('Try is on', async () => !await a.page.evaluate(`${last}.disabled`));
    a.menu('undo'); await until('this PC again, and no question', async () => !/Send to it|not allowed/.test(await words('desk')));
  });
  await step('a new device, with a name of its own', async () => { await a.button('+ WebSocket'); await until('a panel', async () => (await a.page.evaluate(() => document.querySelectorAll('.devices section').length)) === 3); await write('.devices .device input[aria-label="Name of the device"]', 'Light sensor'); await until('its name', async () => /Light sensor/.test(await a.text('.devices .ask'))); await shot('list'); });
  await step('the node shows its device, and takes a new one', async () => {
    await a.page.keyboard.press('Escape'); await a.button('Canvas'); await a.see('[data-n="near"]'); await a.page.click('[data-n="near"] .h'); await a.see('.insp .device'); assert.match(await a.text('.insp .device'), /there/); await wait(300); await shot('node');
    await a.page.evaluate(() => { const s = document.querySelector('.insp select[aria-label="Device"]'); s.value = '+'; s.dispatchEvent(new Event('change', { bubbles: true })); }); await until('Board 2', async () => /Board 2/.test(await a.page.evaluate(() => document.querySelector('.insp select[aria-label="Device"]').selectedOptions[0].textContent))); a.menu('undo');
  });
  assert.deepEqual(a.errors, []); b.stop(); osc.close();
  await step('it ends', async () => { a.menu('save'); await wait(500); await a.close(); await a.end(); });
})().then(() => killAll(), async e => { console.error(e); await killAll(); process.exitCode = 1; }).finally(() => { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 }); setTimeout(() => process.exit(), 500).unref(); });
