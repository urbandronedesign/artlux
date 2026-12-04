#!/usr/bin/env node
/*
 * test:ai-farm — the VP6-2 farm dispatcher against TWO mock ComfyUI machines, no GPU anywhere.
 *
 * `npm run test:ai-farm` compiles plugins/ai-farm/src/farm.ts alone (it is pure Node by design — no
 * electron) into .tmp-ai-farm/ and drives it directly. Each mock is one node:http server that speaks
 * ComfyQ's `GET /federation/self` AND the slice of ComfyUI's API the dispatcher uses (/upload/image,
 * /prompt, /ws with a hand-rolled RFC 6455 handshake, /history, /view, /interrupt, /queue).
 *
 * What it proves:
 *   1. A ComfyQ BEACON (UDP JSON, the snapshot shape) makes a machine appear — as 'pending'.
 *   2. Dispatch is REFUSED while the show is active (the show-safety guard).
 *   3. A 6-job batch is split across both machines; outputs land in dest; temp previews do not.
 *   4. Every output has a `.gen.json` sidecar whose hashes match the api.json, the input and the file.
 *   5. A machine killed mid-job has that job re-queued onto the other one (attempts === 2).
 *   6. The dispatcher's log never carries the prompt text.
 */
const http = require('http');
const crypto = require('crypto');
const dgram = require('dgram');
const fs = require('fs');
const os = require('os');
const path = require('path');

const { Farm } = require(path.join(__dirname, '..', '.tmp-ai-farm', 'farm.js'));

let failures = 0;
const ok = (c, msg) => { if (c) console.log(`  \x1b[32m✓\x1b[0m ${msg}`); else { failures++; console.error(`  \x1b[31m✗\x1b[0m ${msg}`); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
async function until(fn, ms, what) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (fn()) return true; await sleep(50); }
  console.error(`  timed out waiting for: ${what}`); return false;
}

// ── A mock ComfyQ + ComfyUI machine ──────────────────────────────────────────────────────────────
function wsFrame(text) {
  const p = Buffer.from(text);
  const head = p.length < 126 ? Buffer.from([0x81, p.length]) : Buffer.from([0x81, 126, p.length >> 8, p.length & 255]);
  return Buffer.concat([head, p]);
}

function mockMachine(id, { delayMs = 300, onPrompt } = {}) {
  const st = { id, prompts: [], uploads: [], history: {}, sockets: new Map(), conns: new Set(), running: 0, port: 0, killed: false };
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const body = Buffer.concat(chunks);
      const json = (o, code = 200) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
      if (u.pathname === '/federation/self') {
        return json({ v: 1, id, name: `Mock ${id}`, hostname: id, ips: ['127.0.0.1'], apiPort: st.port, mode: 'student',
          gpu: 'MockGPU', vramGb: 24, comfy: { running: true, port: st.port },
          servedWorkflows: [{ id: 'test_wf', name: 'test', port: st.port, busy: st.running > 0, primary: true }],
          accessLocked: false, jobs: { running: null, runningAll: [], scheduled: [] }, ts: Date.now() });
      }
      if (u.pathname === '/upload/image' && req.method === 'POST') {
        const m = /filename="([^"]+)"/.exec(body.toString('latin1'));
        st.uploads.push(m ? m[1] : '?');
        return json({ name: m ? m[1] : 'x.png', subfolder: '', type: 'input' });
      }
      if (u.pathname === '/prompt' && req.method === 'POST') {
        const p = JSON.parse(body.toString('utf8'));
        const pid = crypto.randomUUID();
        st.prompts.push({ pid, graph: p.prompt, clientId: p.client_id });
        st.running++;
        json({ prompt_id: pid, number: st.prompts.length });
        onPrompt?.(st, st.prompts.length);
        const ws = st.sockets.get(p.client_id);
        const send = (o) => { try { ws?.write(wsFrame(JSON.stringify(o))); } catch { /* killed */ } };
        setTimeout(() => send({ type: 'executing', data: { node: '9', prompt_id: pid } }), delayMs / 3);
        setTimeout(() => send({ type: 'progress', data: { value: 5, max: 10, prompt_id: pid, node: '3' } }), delayMs / 2);
        setTimeout(() => {
          if (st.killed) return;
          st.history[pid] = { outputs: {
            9: { images: [{ filename: `out_${pid.slice(0, 6)}.png`, subfolder: '', type: 'output' }] },
            10: { images: [{ filename: 'preview.png', subfolder: '', type: 'temp' }] },
            11: { images: [{ filename: 'artlux_in.png', subfolder: '', type: 'input' }] },
          }, status: { completed: true } };
          st.running--;
          send({ type: 'executing', data: { node: null, prompt_id: pid } });
        }, delayMs);
        return;
      }
      if (u.pathname.startsWith('/history/')) { const pid = decodeURIComponent(u.pathname.slice(9)); return json(st.history[pid] ? { [pid]: st.history[pid] } : {}); }
      if (u.pathname === '/view') { res.writeHead(200, { 'content-type': 'image/png' }); return res.end(Buffer.from(`PNG:${id}:${u.searchParams.get('filename')}`)); }
      if (u.pathname === '/interrupt' || u.pathname === '/queue') return json({});
      json({ error: 'not found' }, 404);
    });
  });
  server.on('connection', (s) => { st.conns.add(s); s.on('close', () => st.conns.delete(s)); });
  server.on('upgrade', (req, socket) => {
    const key = req.headers['sec-websocket-key'];
    const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
    const clientId = new URL(req.url, 'http://x').searchParams.get('clientId');
    st.sockets.set(clientId, socket);
    st.conns.add(socket);
    socket.on('data', (d) => { if ((d[0] & 0x0f) === 0x8) { try { socket.end(Buffer.from([0x88, 0])); } catch { /* */ } } });
    socket.on('error', () => {});
    socket.on('close', () => { st.sockets.delete(clientId); st.conns.delete(socket); });
    socket.write(wsFrame(JSON.stringify({ type: 'status', data: { status: { exec_info: { queue_remaining: 0 } }, sid: clientId } })));
  });
  st.kill = () => { st.killed = true; server.close(); for (const s of st.conns) s.destroy(); };
  return new Promise((r) => server.listen(0, '127.0.0.1', () => { st.port = server.address().port; st.server = server; r(st); }));
}

// ── A workflow pack (ComfyQ's folder shape) ─────────────────────────────────────────────────────
function makePack(root) {
  const dir = path.join(root, 'workflows', 'test_wf');
  fs.mkdirSync(dir, { recursive: true });
  const api = {
    3: { class_type: 'KSampler', inputs: { seed: 0, steps: 20, model: ['4', 0] } },
    4: { class_type: 'CheckpointLoaderSimple', inputs: { ckpt_name: 'sdxl_base_1.0.safetensors' } },
    6: { class_type: 'CLIPTextEncode', inputs: { text: '' } },
    10: { class_type: 'LoadImage', inputs: { image: 'placeholder.png' } },
    9: { class_type: 'SaveImage', inputs: { images: ['8', 0], filename_prefix: 'ArtLux' } },
  };
  fs.writeFileSync(path.join(dir, 'test_wf.api.json'), JSON.stringify(api, null, 2));
  fs.writeFileSync(path.join(dir, 'test_wf.meta.json'), JSON.stringify({
    schemaVersion: 1, id: 'test_wf', name: 'Test inpaint', workflowFile: 'test_wf.api.json', apiFormat: true,
    license: 'https://example.invalid/terms',
    exposedParameters: [
      { key: 'cliptextencode_text_6', nodeId: '6', field: 'text', type: 'textarea', label: 'Prompt', default: '' },
      { key: 'ksampler_seed_3', nodeId: '3', field: 'seed', type: 'number', label: 'Seed', default: 0 },
      { key: 'loadimage_image_10', nodeId: '10', field: 'image', type: 'image', label: 'Plate', required: true },
    ],
  }, null, 2));
  return path.join(dir, 'test_wf.api.json');
}

(async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'artlux-aifarm-'));
  const apiPath = makePack(root);
  const plate = path.join(root, 'plate.png');
  fs.writeFileSync(plate, Buffer.from('fake plate bytes'));
  const dest = path.join(root, 'project', 'assets', 'generated');

  const A = await mockMachine('mock-A', { delayMs: 300 });
  // B dies under its SECOND job: the socket drops before the result exists.
  const B = await mockMachine('mock-B', { delayMs: 300, onPrompt: (st, n) => { if (n === 2) setTimeout(() => st.kill(), 80); } });

  const logs = [];
  const beaconPort = 42000 + Math.floor(Math.random() * 2000);
  const prefs = { manual: [`127.0.0.1:${B.port}`], accepted: [], excluded: [], workflowDirs: [path.join(root, 'workflows')] };
  const farm = new Farm({
    prefs, savePrefs: () => {},
    log: (ev, d) => logs.push(`${ev} ${JSON.stringify(d ?? {})}`),
    defaultDest: () => dest,
    beacon: { port: beaconPort, group: '239.255.42.99' },
    pollMs: 400,
  });
  farm.start();

  console.log('discovery');
  await sleep(150);
  const beacon = Buffer.from(JSON.stringify({ v: 1, id: 'mock-A', name: 'Mock A', hostname: 'mock-a', ips: ['127.0.0.1'], apiPort: A.port,
    servedWorkflows: [{ id: 'test_wf', port: A.port, busy: false }], accessLocked: false, ts: Date.now() }));
  const tx = dgram.createSocket('udp4');
  await new Promise((r) => tx.send(beacon, beaconPort, '127.0.0.1', r));
  tx.close();
  await until(() => farm.listMachines().length === 2, 3000, 'both machines listed');
  const ma = farm.listMachines().find((m) => m.id === 'mock-A');
  const mb = farm.listMachines().find((m) => m.id === 'mock-B');
  ok(ma && ma.source === 'beacon' && ma.consent === 'pending', 'beaconed machine appears as pending (no consent yet)');
  ok(mb && mb.source === 'manual' && mb.consent === 'accepted', 'typed address is accepted, probed via /federation/self');
  ok(ma && ma.lanes[0]?.port === A.port, 'lane port read from servedWorkflows');

  console.log('show safety');
  farm.setShowActive(true, 'test');
  const refused = farm.submit({ workflowId: 'test_wf', params: {}, inputFiles: { loadimage_image_10: plate } });
  ok(!refused.ok && /show is playing/.test(refused.reason), 'submit refused while the show is active');
  ok(A.prompts.length + B.prompts.length === 0, 'nothing reached a machine');
  farm.setShowActive(false);

  console.log('batch');
  farm.accept('mock-A');
  const reqs = Array.from({ length: 6 }, (_, i) => ({ workflowId: 'test_wf', params: { cliptextencode_text_6: `a red forest, layer ${i}` }, inputFiles: { loadimage_image_10: plate } }));
  const res = farm.submitBatch(reqs);
  ok(res.ok && res.jobIds.length === 6, 'batch of 6 accepted');
  await until(() => farm.listJobs().every((j) => j.state === 'done' || j.state === 'failed'), 20000, 'all jobs finished');
  const jobs = farm.listJobs();
  ok(jobs.every((j) => j.state === 'done'), `all 6 done (${jobs.map((j) => j.state).join(',')})`);
  ok(A.prompts.length >= 1 && B.prompts.length >= 1, `split across both machines (A ${A.prompts.length}, B ${B.prompts.length})`);
  const doneOn = (id) => jobs.filter((j) => j.machineId === id).length;
  ok(doneOn('mock-A') >= 1 && doneOn('mock-B') >= 1, `finished on both (A ${doneOn('mock-A')}, B ${doneOn('mock-B')})`);
  const retried = jobs.filter((j) => j.attempts === 2);
  ok(retried.length === 1 && retried[0].machineId === 'mock-A', 'the job on the killed machine was re-queued and finished elsewhere');
  ok(farm.listMachines().find((m) => m.id === 'mock-B')?.online === false, 'killed machine marked gone');

  console.log('graph + outputs + provenance');
  const g = A.prompts[A.prompts.length - 1].graph;
  ok(/^a red forest/.test(g['6'].inputs.text), 'prompt param filled into the graph');
  ok(/^artlux_[0-9a-f]{16}\.png$/.test(g['10'].inputs.image) && A.uploads.includes(g['10'].inputs.image), 'input uploaded and wired by its uploaded name');
  ok(g['3'].inputs.seed !== 0 || A.prompts.some((p) => p.graph['3'].inputs.seed !== 0), 'seed drawn');
  ok(fs.readFileSync(apiPath, 'utf8').includes('"text": ""'), 'pack graph on disk untouched (deep copy)');
  const apiSha = sha(fs.readFileSync(apiPath));
  const plateSha = sha(fs.readFileSync(plate));
  let sidecarsOk = true;
  for (const j of jobs) {
    if (j.outputs.length !== 1) { sidecarsOk = false; console.error('   outputs', j.outputs); continue; }
    const f = j.outputs[0];
    if (!fs.existsSync(f) || !fs.existsSync(`${f}.gen.json`)) { sidecarsOk = false; continue; }
    const s = JSON.parse(fs.readFileSync(`${f}.gen.json`, 'utf8'));
    if (s.workflow.apiSha256 !== apiSha || s.inputs[0].sha256 !== plateSha || s.output.sha256 !== sha(fs.readFileSync(f))
      || s.machine.id !== j.machineId || typeof s.seeds.ksampler_seed_3 !== 'number' || s.models[0]?.file !== 'sdxl_base_1.0.safetensors'
      || s.license !== 'https://example.invalid/terms' || !s.params.cliptextencode_text_6) { sidecarsOk = false; console.error('   bad sidecar', s); }
  }
  ok(sidecarsOk, 'one output per job (temp + input records skipped), each with a matching .gen.json');
  ok(fs.readdirSync(dest).length === 12, `dest holds 6 files + 6 sidecars (${fs.readdirSync(dest).length})`);
  ok(!logs.some((l) => l.includes('red forest')), 'no prompt text in the log');
  ok(logs.some((l) => l.startsWith('job.requeue')), 'the re-queue was logged');

  console.log('cancel');
  const one = farm.submit({ workflowId: 'test_wf', params: {}, inputFiles: { loadimage_image_10: plate } });
  await until(() => farm.listJobs().find((j) => j.id === one.jobIds[0])?.state === 'running', 3000, 'job running');
  await farm.cancel(one.jobIds[0]);
  await until(() => farm.listJobs().find((j) => j.id === one.jobIds[0])?.state === 'cancelled', 3000, 'job cancelled');
  ok(farm.listJobs().find((j) => j.id === one.jobIds[0])?.state === 'cancelled', 'cancel stops a running job');

  farm.stop();
  A.kill();
  try { fs.rmSync(root, { recursive: true, force: true }); } catch { /* */ }
  if (failures) { console.error(`\n\x1b[31mtest:ai-farm FAILED (${failures})\x1b[0m`); process.exit(1); }
  console.log('\n\x1b[32mtest:ai-farm OK\x1b[0m');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
