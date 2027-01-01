#!/usr/bin/env node
// THE APP'S OWN LED SAMPLING STOPS ONLY WHEN NOBODY CAN USE IT (engine/ledGate.ts, decision D2). The handover is the
// risk: a gate that idles one case too many leaves a dark rig in an emergency, and a read-back published too early puts
// an old picture on the wire. Neither shows in a typecheck.
//   node scripts/test-led-pipeline-gate.cjs      (no Electron, no app, no engine)
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
const esbuild = require('esbuild');

const W = fs.mkdtempSync(path.join(os.tmpdir(), 'artlux-led-gate-'));
let failures = 0;
const check = (name, ok) => { console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}`); if (!ok) failures++; };
const out = path.join(W, 'gate.cjs');
esbuild.buildSync({ entryPoints: [path.join(ROOT, 'src/renderer/engine/ledGate.ts')], bundle: true, platform: 'node', format: 'cjs', outfile: out, logLevel: 'error' });
const { ledSamplerIdle, SamplerWarmth } = require(out);
const settle = () => new Promise((r) => setImmediate(r));
const deferred = () => { let resolve, reject; const p = new Promise((a, b) => { resolve = a; reject = b; }); return { p, resolve, reject }; };

(async () => {
  console.log('\n=== the gate ===');
  const idle = { engineOn: true, ownedRev: 7, docRev: 7, watched: false };
  check('idle: the engine owns this document and nobody watches', ledSamplerIdle(idle) === true);
  check('no engine: runs', ledSamplerIdle({ ...idle, engineOn: false }) === false);
  check('the engine owns nothing (dead, hung, refused, restarting): runs', ledSamplerIdle({ ...idle, ownedRev: null }) === false);
  check('a newer document is not answered yet: runs', ledSamplerIdle({ ...idle, docRev: 8 }) === false);
  check('an answer for a later revision (a reloaded renderer): runs', ledSamplerIdle({ ...idle, docRev: 1 }) === false);
  check('somebody watches: runs', ledSamplerIdle({ ...idle, watched: true }) === false);
  check('cannot tell whether somebody watches: runs', ledSamplerIdle({ ...idle, watched: undefined }) === false);

  console.log('\n=== the first read-back after idling ===');
  const a = [1], b = [2];
  {
    const w = new SamplerWarmth();
    check('never idled: fresh, no fence (nothing changes without an engine)', w.fresh && !w.wantsFence);
    w.cool();
    check('after idling: not fresh, wants a fence', !w.fresh && w.wantsFence);
    const d = deferred();
    w.fence(d.p, () => a);
    check('fence pending: not fresh, no second fence', !w.fresh && !w.wantsFence);
    d.resolve(); await settle();
    check('fence landed, same buffer: fresh', w.fresh);
  }
  {
    const w = new SamplerWarmth(); w.cool();
    let buf = a; const d = deferred();
    w.fence(d.p, () => buf);
    buf = b; d.resolve(); await settle();
    check('the buffer was replaced meanwhile (zeros): not fresh, fences again', !w.fresh && w.wantsFence);
  }
  {
    const w = new SamplerWarmth(); w.cool();
    const d = deferred();
    w.fence(d.p, () => a);
    w.cool(); d.resolve(); await settle();
    check('idled again before the fence landed: the old fence does not count', !w.fresh);
  }
  {
    const w = new SamplerWarmth(); w.cool();
    const d = deferred();
    w.fence(d.p, () => a);
    d.reject(new Error('device lost')); await settle();
    check('a failed fence is asked again', !w.fresh && w.wantsFence);
    w.synchronous();
    check('a synchronous sampler (WebGL) is fresh at once', w.fresh);
  }

  fs.rmSync(W, { recursive: true, force: true });
  console.log(failures ? `\n${failures} FAILED` : '\nall passed');
  process.exit(failures ? 1 : 0);
})();
