// ai-farm — THE DISPATCHER CORE (VP6-2, plans/virtual-production.md §9.0 + §9.6).
//
// Finds ComfyUI machines behind ComfyQ on the LAN, hands them ComfyUI workflows, and lands the results
// as FILES with a provenance sidecar. The show PC computes nothing: everything here is network and disk.
//
// ⚠ PURE NODE. No `electron`, no engine, no renderer: plugin.main.ts wires it to Electron, and
// scripts/test-ai-farm.cjs compiles THIS file alone and drives it against mock ComfyUI servers. An
// `electron` import here would break the test, and `verify:invariants` refuses any import of the
// engine (dispatch traffic must never run there, §9.0 "Show safety").
//
// WHAT WE SPEAK, AND WHAT WE DO NOT.
//   · ComfyQ (github.com/b2renger/ComfyQ, NO LICENCE — we copy none of its code, we only speak its
//     protocol). Its LAN beacon is a UDP datagram of JSON, sent every 5 s to the multicast group
//     239.255.42.99:41999 AND to each interface's directed broadcast AND 255.255.255.255
//     (server/federation/beacon.js). The payload is the same object `GET /federation/self` returns
//     (server/federation/statusSnapshot.js → buildSnapshot): { v, id, name, hostname, ips, apiPort,
//     comfy{running,port}, servedWorkflows[{id, port, busy, …}], accessLocked, jobs, ts }. One lane per
//     served workflow, each its own ComfyUI on `port`.
//   · ComfyUI's OWN HTTP API (stable, documented) for the work: POST /upload/image, POST /prompt,
//     WS /ws?clientId=, GET /history/{id}, GET /view, POST /interrupt, POST /queue {delete}. Never
//     ComfyQ's internal job routes or Socket.IO events — undocumented, and they would change under us.
//
// CONSENT BEFORE TRAFFIC. A beacon makes a machine VISIBLE ('pending'); it receives nothing until the
// operator accepts it. Typing an address is itself the acceptance. ComfyUI has no auth at all, so the
// one thing that stands between project media and an arbitrary LAN box is this rule.
//
// NOTHING SECRET IN THE LOG. The `log` callback gets workflow ids, job ids, machine ids and timings.
// Never a prompt, never a parameter value — those go to the sidecar beside the result, in the project.

import * as dgram from 'node:dgram';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import type {
  FarmJob, FarmLane, FarmMachine, FarmPrefs, SubmitRequest, SubmitResult, WorkflowMeta, WorkflowPack, WorkflowParam,
} from './types';

export const COMFYQ_BEACON_GROUP = '239.255.42.99';
export const COMFYQ_BEACON_PORT = 41999;
/** A machine not heard from for this long is "gone" (owner's spec). */
export const GONE_MS = 30_000;
/** A job runs at most 1 + MAX_RETRIES times when machines drop out under it. */
export const MAX_RETRIES = 2;
/** The default ComfyQ server port (config.server.port). An address typed without a port means this. */
export const COMFYQ_DEFAULT_PORT = 3000;

const UPLOAD_TYPES = new Set(['image', 'mask', 'video', 'audio', 'model3d', 'file']);
const MODEL_FILE_RX = /\.(safetensors|ckpt|pt|pth|gguf|bin|onnx|sft)$/i;

export interface FarmOptions {
  prefs: FarmPrefs;
  savePrefs(p: FarmPrefs): void;
  /** Machine-log line. Receives ids and timings only — see the header. */
  log(ev: string, d?: Record<string, unknown>): void;
  onChange?(what: 'machines' | 'jobs'): void;
  /** Where results land when a request names no `dest` (the host's project assets/generated). Null = unsaved project. */
  defaultDest?(): string | null;
  /** Extra workflow-pack roots besides prefs.workflowDirs (e.g. <project>/workflows). */
  extraWorkflowDirs?(): string[];
  /** Listen for ComfyQ beacons. Default true; the test points it at a private port. */
  beacon?: { port?: number; group?: string } | false;
  pollMs?: number;
  goneMs?: number;
}

interface JobInternal extends FarmJob {
  req: SubmitRequest;
  pack: WorkflowPack;
  dest: string;
  promptId?: string;
  lane?: FarmLane;
  cancel?: () => void;
  cancelRequested?: boolean;
}

// Why the run ended, when it did not succeed. 'drop' re-queues (the machine is the problem, not the
// job); 'workflow' does not (ComfyUI rejected or failed the graph — it would fail anywhere).
class RunError extends Error { constructor(public kind: 'drop' | 'workflow' | 'cancel', msg: string) { super(msg); } }

function sha256(buf: Buffer | string): string { return createHash('sha256').update(buf).digest('hex'); }

async function http(url: string, init: RequestInit & { timeoutMs?: number } = {}): Promise<Response> {
  const { timeoutMs = 5000, ...rest } = init;
  return fetch(url, { ...rest, signal: AbortSignal.timeout(timeoutMs) });
}

/** `host:port` → parts. A bare host means ComfyQ's default port. IPv6 needs brackets. */
export function parseAddress(s: string): { host: string; port: number; key: string } | null {
  const t = String(s ?? '').trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  if (!t) return null;
  const m = /^\[([^\]]+)\](?::(\d+))?$/.exec(t) ?? /^([^:]+)(?::(\d+))?$/.exec(t);
  if (!m) return null;
  const port = m[2] ? parseInt(m[2], 10) : COMFYQ_DEFAULT_PORT;
  if (!(port > 0 && port < 65536)) return null;
  const host = m[1];
  return { host, port, key: `${host}:${port}` };
}

/** Read one `workflows/<id>/` pack. Same shape ComfyQ reads, so one folder serves both. */
export function readPack(dir: string): WorkflowPack | null {
  const id = path.basename(dir);
  const metaPath = path.join(dir, `${id}.meta.json`);
  try {
    const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as WorkflowMeta;
    if (!meta || !Array.isArray(meta.exposedParameters)) return null;
    const apiPath = path.join(dir, meta.workflowFile || `${id}.api.json`);
    const bytes = fs.readFileSync(apiPath);
    JSON.parse(bytes.toString('utf8')); // must parse — a broken graph is not a pack
    return { id: meta.id || id, dir, meta: { ...meta, id: meta.id || id }, apiPath, apiSha256: sha256(bytes) };
  } catch { return null; }
}

export function scanPacks(roots: string[]): WorkflowPack[] {
  const out = new Map<string, WorkflowPack>();
  for (const root of roots) {
    let names: string[] = [];
    try { names = fs.readdirSync(root); } catch { continue; }
    for (const n of names) {
      if (n.startsWith('_') || n.startsWith('.')) continue; // ComfyQ's _candidate_workflows etc.
      const p = readPack(path.join(root, n));
      if (p && !out.has(p.id)) out.set(p.id, p); // first root wins: project before user library
    }
  }
  return [...out.values()];
}

// Every {filename, subfolder, type} record in a /history entry's outputs. Our own walk (ComfyQ does the
// same thing generically): no class_type assumptions, inputs skipped (ComfyUI ≥0.35 echoes uploads
// back as type:'input'), temp previews skipped unless the meta names the node explicitly.
export function collectOutputs(outputs: Record<string, unknown>, only?: string[]): { node: string; filename: string; subfolder: string; type: string }[] {
  const res: { node: string; filename: string; subfolder: string; type: string }[] = [];
  const walk = (v: unknown, node: string, depth: number) => {
    if (!v || depth > 4) return;
    if (Array.isArray(v)) { for (const x of v) walk(x, node, depth + 1); return; }
    if (typeof v !== 'object') return;
    const o = v as Record<string, unknown>;
    if (typeof o.filename === 'string') {
      const type = typeof o.type === 'string' ? o.type : 'output';
      if (type === 'input') return;
      if (type === 'temp' && !only) return;
      res.push({ node, filename: o.filename, subfolder: typeof o.subfolder === 'string' ? o.subfolder : '', type });
      return;
    }
    for (const x of Object.values(o)) walk(x, node, depth + 1);
  };
  for (const [node, v] of Object.entries(outputs ?? {})) {
    if (only && !only.includes(node)) continue;
    walk(v, node, 0);
  }
  return res;
}

function isSeedParam(p: WorkflowParam): boolean {
  return p.type === 'seed' || (p.type === 'number' && /seed/i.test(p.field));
}

export class Farm {
  private machines = new Map<string, FarmMachine & { manualKey?: string; dispatched: number }>();
  private jobs = new Map<string, JobInternal>();
  private busyLanes = new Set<string>(); // `${machineId}|${port}` running one of OUR jobs
  private sock: dgram.Socket | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private polling = false;
  private showActive = false;
  private showReason = '';
  private readonly goneMs: number;

  constructor(private opts: FarmOptions) { this.goneMs = opts.goneMs ?? GONE_MS; }

  // ── Lifecycle ─────────────────────────────────────────────────────────────────────────────────
  start(): void {
    if (this.opts.beacon !== false) this.listenBeacon(this.opts.beacon?.port ?? COMFYQ_BEACON_PORT, this.opts.beacon?.group ?? COMFYQ_BEACON_GROUP);
    const ms = this.opts.pollMs ?? 5000;
    void this.poll();
    this.pollTimer = setInterval(() => { void this.poll(); }, ms);
    (this.pollTimer as { unref?: () => void }).unref?.();
  }

  stop(): void {
    if (this.pollTimer) { clearInterval(this.pollTimer); this.pollTimer = null; }
    try { this.sock?.close(); } catch { /* already closed */ }
    this.sock = null;
    for (const j of this.jobs.values()) j.cancel?.();
  }

  private listenBeacon(port: number, group: string): void {
    const s = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    s.on('error', (e) => { this.opts.log('beacon.error', { message: e.message }); });
    s.on('message', (buf, rinfo) => {
      let snap: Record<string, unknown>;
      try { snap = JSON.parse(buf.toString('utf8')); } catch { return; }
      if (!snap || typeof snap.id !== 'string' || !snap.id) return;
      this.ingest(snap, rinfo.address, 'beacon');
    });
    s.bind(port, () => {
      // Multicast is ComfyQ's (a); the broadcasts (b, c) arrive on the bound port with no membership.
      try { s.addMembership(group); } catch { /* no multicast route — broadcast still arrives */ }
      this.opts.log('beacon.listen', { port });
    });
    this.sock = s;
  }

  // ── Discovery ─────────────────────────────────────────────────────────────────────────────────
  /** Fold a ComfyQ status snapshot (beacon or /federation/self) into the machine list. */
  private ingest(snap: Record<string, unknown>, address: string, source: 'beacon' | 'manual', manualKey?: string): FarmMachine {
    const id = (typeof snap.id === 'string' && snap.id) || manualKey || address;
    const prev = this.machines.get(id);
    const served = Array.isArray(snap.servedWorkflows) ? snap.servedWorkflows as Record<string, unknown>[] : [];
    const lanes: FarmLane[] = served
      .filter((w) => typeof w.port === 'number' && typeof w.id === 'string')
      .map((w) => ({ workflowId: w.id as string, port: w.port as number, busy: !!w.busy }));
    const m = {
      id,
      name: String(snap.name || snap.hostname || address),
      hostname: String(snap.hostname || ''),
      address,
      apiPort: Number(snap.apiPort) || prev?.apiPort || COMFYQ_DEFAULT_PORT,
      source: prev?.source === 'manual' || source === 'manual' ? 'manual' as const : 'beacon' as const,
      consent: 'pending' as const,
      online: true,
      lastSeen: Date.now(),
      lanes,
      accessLocked: !!snap.accessLocked,
      gpu: typeof snap.gpu === 'string' ? snap.gpu : undefined,
      vramGb: typeof snap.vramGb === 'number' ? snap.vramGb : undefined,
      inflight: prev?.inflight ?? 0,
      dispatched: prev?.dispatched ?? 0,
      manualKey: manualKey ?? prev?.manualKey,
    };
    m.consent = this.consentOf(m) as never;
    if (!prev) this.opts.log('machine.found', { machine: id, source, consent: m.consent });
    this.machines.set(id, m);
    this.opts.onChange?.('machines');
    this.pump();
    return m;
  }

  private consentOf(m: { id: string; source: string; manualKey?: string }): FarmMachine['consent'] {
    const p = this.opts.prefs;
    if (p.excluded.includes(m.id)) return 'excluded';
    if (p.accepted.includes(m.id)) return 'accepted';
    if (m.manualKey && p.manual.includes(m.manualKey)) return 'accepted'; // typing the address IS consent
    return 'pending';
  }

  /** Probe one address: ComfyQ first (/federation/self), then a bare ComfyUI (/system_stats). */
  private async probe(host: string, port: number, manualKey?: string): Promise<boolean> {
    const base = `http://${host.includes(':') ? `[${host}]` : host}:${port}`;
    try {
      const r = await http(`${base}/federation/self`, { timeoutMs: 2500 });
      if (r.ok) { this.ingest(await r.json() as Record<string, unknown>, host, manualKey ? 'manual' : 'beacon', manualKey); return true; }
    } catch { /* not ComfyQ, or down */ }
    if (!manualKey) return false;
    // A bare ComfyUI typed in by address: one lane that serves whatever we send it ('*').
    try {
      const r = await http(`${base}/system_stats`, { timeoutMs: 2500 });
      if (!r.ok) return false;
      let busy = false;
      try {
        const q = await (await http(`${base}/queue`, { timeoutMs: 2500 })).json() as { queue_running?: unknown[] };
        busy = (q.queue_running?.length ?? 0) > 0;
      } catch { /* unknown → not busy */ }
      this.ingest({ id: manualKey, name: `ComfyUI ${manualKey}`, apiPort: port, servedWorkflows: [{ id: '*', port, busy }] }, host, 'manual', manualKey);
      return true;
    } catch { return false; }
  }

  /** One discovery round: probe every typed address and every known machine, then age the list. */
  async poll(): Promise<void> {
    if (this.polling) return;
    this.polling = true;
    try {
      const jobs: Promise<unknown>[] = [];
      const probed = new Set<string>();
      for (const key of this.opts.prefs.manual) {
        const a = parseAddress(key); if (!a) continue;
        probed.add(a.key);
        jobs.push(this.probe(a.host, a.port, a.key));
      }
      for (const m of this.machines.values()) {
        const key = `${m.address}:${m.apiPort}`;
        if (probed.has(key) || m.consent === 'excluded' || m.manualKey) continue;
        jobs.push(this.probe(m.address, m.apiPort));
      }
      await Promise.allSettled(jobs);
      this.age();
    } finally { this.polling = false; }
  }

  private age(): void {
    const now = Date.now();
    let changed = false;
    for (const m of this.machines.values()) {
      const online = now - m.lastSeen < this.goneMs;
      if (online !== m.online) { m.online = online; changed = true; this.opts.log(online ? 'machine.back' : 'machine.gone', { machine: m.id }); }
    }
    if (changed) this.opts.onChange?.('machines');
  }

  /** The dispatcher saw a machine fail under a job: treat it as gone now, not in 30 s. */
  private markGone(id: string): void {
    const m = this.machines.get(id);
    if (!m) return;
    m.lastSeen = 0;
    if (m.online) { m.online = false; this.opts.log('machine.gone', { machine: id, why: 'dropped a job' }); }
    this.opts.onChange?.('machines');
  }

  listMachines(): FarmMachine[] {
    return [...this.machines.values()].map(({ manualKey: _k, dispatched: _d, ...m }) => ({ ...m, lanes: m.lanes.map((l) => ({ ...l })) }));
  }

  private savePrefs(): void { this.opts.savePrefs(this.opts.prefs); }
  private refreshConsent(): void {
    for (const m of this.machines.values()) m.consent = this.consentOf(m);
    this.opts.onChange?.('machines');
    this.pump();
  }

  accept(id: string): void {
    const p = this.opts.prefs;
    p.excluded = p.excluded.filter((x) => x !== id);
    if (!p.accepted.includes(id)) p.accepted.push(id);
    this.savePrefs(); this.refreshConsent();
    this.opts.log('machine.accepted', { machine: id });
  }

  exclude(id: string): void {
    const p = this.opts.prefs;
    p.accepted = p.accepted.filter((x) => x !== id);
    const m = this.machines.get(id);
    if (m?.manualKey) p.manual = p.manual.filter((x) => x !== m.manualKey);
    if (!p.excluded.includes(id)) p.excluded.push(id);
    this.savePrefs(); this.refreshConsent();
  }

  /** Drop every standing decision about a machine. A beaconing one comes back as 'pending'. */
  forget(id: string): void {
    const p = this.opts.prefs;
    const m = this.machines.get(id);
    p.accepted = p.accepted.filter((x) => x !== id);
    p.excluded = p.excluded.filter((x) => x !== id);
    if (m?.manualKey) p.manual = p.manual.filter((x) => x !== m.manualKey);
    this.machines.delete(id);
    this.savePrefs(); this.refreshConsent();
  }

  async addManual(address: string): Promise<{ ok: boolean; reason?: string; id?: string }> {
    const a = parseAddress(address);
    if (!a) return { ok: false, reason: 'Not an address. Use host:port (ComfyQ is :3000, a bare ComfyUI :8188).' };
    if (!this.opts.prefs.manual.includes(a.key)) { this.opts.prefs.manual.push(a.key); this.savePrefs(); }
    const ok = await this.probe(a.host, a.port, a.key);
    const m = [...this.machines.values()].find((x) => x.manualKey === a.key);
    return ok ? { ok: true, id: m?.id } : { ok: true, reason: 'Saved, but nothing answered there yet — it will be retried.' };
  }

  // ── Workflows ─────────────────────────────────────────────────────────────────────────────────
  workflowRoots(): string[] {
    return [...(this.opts.extraWorkflowDirs?.() ?? []), ...this.opts.prefs.workflowDirs];
  }
  listWorkflows(): WorkflowPack[] { return scanPacks(this.workflowRoots()); }

  // ── Show safety ───────────────────────────────────────────────────────────────────────────────
  /**
   * THE GUARD (§9.0): no job is dispatched while the show plays. Submissions are refused and queued
   * jobs are HELD (not dropped) until it clears; jobs already running on a farm machine finish there
   * and land as files — the computing is not on this PC, and results never reach the wall live.
   * `verify:invariants` checks that submit and pump both consult `isShowActive()`.
   */
  setShowActive(active: boolean, reason = ''): void {
    if (active === this.showActive) return;
    this.showActive = active; this.showReason = reason;
    this.opts.log(active ? 'show.guard.on' : 'show.guard.off', { reason });
    this.opts.onChange?.('jobs');
    if (!active) this.pump();
  }
  isShowActive(): boolean { return this.showActive; }

  // ── Jobs ──────────────────────────────────────────────────────────────────────────────────────
  listJobs(): FarmJob[] {
    return [...this.jobs.values()].map(({ req: _r, pack: _p, dest: _d, lane: _l, cancel: _c, cancelRequested: _cr, promptId: _pi, ...j }) => ({ ...j, outputs: [...j.outputs] }));
  }

  submit(req: SubmitRequest): SubmitResult { return this.submitBatch([req]); }

  /** A batch is N independent jobs; the pump spreads them over every machine that serves the workflow. */
  submitBatch(reqs: SubmitRequest[]): SubmitResult {
    if (this.isShowActive()) return { ok: false, reason: `Refused: the show is playing${this.showReason ? ` (${this.showReason})` : ''}. Generation is a preparation tool — stop the show first.` };
    if (!reqs.length) return { ok: false, reason: 'Nothing to submit.' };
    const packs = new Map(this.listWorkflows().map((p) => [p.id, p]));
    const batchId = randomUUID();
    const made: JobInternal[] = [];
    for (const req of reqs) {
      const pack = packs.get(req.workflowId);
      if (!pack) return { ok: false, reason: `No workflow pack "${req.workflowId}" in ${this.workflowRoots().join(', ') || '(no workflow folder)'}.` };
      const dest = req.dest || this.opts.defaultDest?.() || null;
      if (!dest) return { ok: false, reason: 'Save the project first: results land in its assets/ folder.' };
      for (const [k, f] of Object.entries(req.inputFiles ?? {})) {
        if (!fs.existsSync(f)) return { ok: false, reason: `Input "${k}": file not found.` };
      }
      made.push({
        id: randomUUID(), workflowId: pack.id, state: 'queued', progress: 0, machineId: null, attempts: 0,
        createdAt: Date.now(), outputs: [], batchId, req, pack, dest,
      });
    }
    for (const j of made) this.jobs.set(j.id, j);
    this.opts.log('batch.submit', { batch: batchId, workflow: reqs[0].workflowId, jobs: made.length });
    this.opts.onChange?.('jobs');
    this.pump();
    return { ok: true, jobIds: made.map((j) => j.id) };
  }

  async cancel(jobId: string): Promise<boolean> {
    const j = this.jobs.get(jobId);
    if (!j || j.state === 'done' || j.state === 'failed' || j.state === 'cancelled') return false;
    j.cancelRequested = true;
    if (j.state === 'queued') { this.finish(j, 'cancelled'); return true; }
    const m = j.machineId ? this.machines.get(j.machineId) : null;
    if (m && j.lane && j.promptId) {
      const base = `http://${m.address}:${j.lane.port}`;
      const body = JSON.stringify({ prompt_id: j.promptId });
      // Interrupt the running prompt (newer ComfyUI scopes it to prompt_id; older interrupts what runs),
      // and remove it from the queue in case it has not started yet.
      await Promise.allSettled([
        http(`${base}/interrupt`, { method: 'POST', body, headers: { 'content-type': 'application/json' } }),
        http(`${base}/queue`, { method: 'POST', body: JSON.stringify({ delete: [j.promptId] }), headers: { 'content-type': 'application/json' } }),
      ]);
    }
    j.cancel?.();
    return true;
  }

  /** Forget finished jobs (the files stay). */
  clearFinished(): void {
    for (const [id, j] of this.jobs) if (j.state === 'done' || j.state === 'failed' || j.state === 'cancelled') this.jobs.delete(id);
    this.opts.onChange?.('jobs');
  }

  private finish(j: JobInternal, state: 'done' | 'failed' | 'cancelled', error?: string): void {
    j.state = state; j.error = error; j.finishedAt = Date.now(); j.cancel = undefined;
    this.opts.log(`job.${state}`, { job: j.id, workflow: j.workflowId, machine: j.machineId, attempts: j.attempts, ms: j.finishedAt - j.createdAt, ...(error ? { error } : {}) });
    this.opts.onChange?.('jobs');
  }

  /** Least-loaded accepted, online machine with a free lane serving the workflow. */
  private pick(workflowId: string): { m: FarmMachine & { dispatched: number }; lane: FarmLane } | null {
    let best: { m: FarmMachine & { dispatched: number }; lane: FarmLane } | null = null;
    for (const m of this.machines.values()) {
      if (m.consent !== 'accepted' || !m.online || m.accessLocked) continue;
      for (const lane of m.lanes) {
        if (lane.workflowId !== workflowId && lane.workflowId !== '*') continue;
        const key = `${m.id}|${lane.port}`;
        if (this.busyLanes.has(key)) continue;
        // ComfyQ's busy flag counts OUR job too; a lane busy with nothing of ours is someone else's
        // booking or job — respect it (§9.0 "We respect ComfyQ's bookings").
        if (lane.busy && m.inflight === 0) continue;
        if (!best || m.inflight < best.m.inflight || (m.inflight === best.m.inflight && m.dispatched < best.m.dispatched)) best = { m, lane };
      }
    }
    return best;
  }

  private pump(): void {
    if (this.isShowActive()) return; // THE GUARD: queued jobs wait for the show to stop.
    for (const j of this.jobs.values()) {
      if (j.state !== 'queued') continue;
      const p = this.pick(j.workflowId);
      if (!p) continue;
      const key = `${p.m.id}|${p.lane.port}`;
      this.busyLanes.add(key);
      p.m.inflight++; p.m.dispatched++;
      j.machineId = p.m.id; j.lane = p.lane; j.attempts++; j.state = 'uploading'; j.progress = 0;
      this.opts.onChange?.('jobs');
      void this.run(j, p.m).finally(() => {
        this.busyLanes.delete(key);
        p.m.inflight = Math.max(0, p.m.inflight - 1);
        this.pump();
      });
    }
  }

  private async run(j: JobInternal, m: FarmMachine): Promise<void> {
    const lane = j.lane!;
    const base = `http://${m.address}:${lane.port}`;
    const t0 = Date.now();
    this.opts.log('job.dispatch', { job: j.id, workflow: j.workflowId, machine: m.id, attempt: j.attempts });
    try {
      // 1. Inputs → the machine's ComfyUI input folder. Content-addressed names, so a retry or a batch
      //    sharing one plate re-uploads the same name (overwrite) instead of littering the input dir.
      const inputs: { key: string; file: string; sha256: string; uploadedAs: string }[] = [];
      for (const [key, file] of Object.entries(j.req.inputFiles ?? {})) {
        const bytes = fs.readFileSync(file);
        const h = sha256(bytes);
        const fd = new FormData();
        fd.append('image', new Blob([new Uint8Array(bytes)]), `artlux_${h.slice(0, 16)}${path.extname(file).toLowerCase()}`);
        fd.append('overwrite', 'true');
        fd.append('type', 'input');
        const r = await http(`${base}/upload/image`, { method: 'POST', body: fd, timeoutMs: 120_000 }).catch((e) => { throw new RunError('drop', `upload: ${e.message}`); });
        if (!r.ok) throw new RunError('workflow', `upload refused (${r.status})`);
        const u = await r.json() as { name: string; subfolder?: string };
        inputs.push({ key, file: path.basename(file), sha256: h, uploadedAs: u.subfolder ? `${u.subfolder}/${u.name}` : u.name });
      }
      if (j.cancelRequested) throw new RunError('cancel', 'cancelled');

      // 2. The graph: a FRESH parse per job is the deep copy — two jobs never share a mutated graph.
      const graph = JSON.parse(fs.readFileSync(j.pack.apiPath, 'utf8')) as Record<string, { class_type?: string; inputs?: Record<string, unknown> }>;
      const params: Record<string, unknown> = {};
      const seeds: Record<string, number> = {};
      for (const p of j.pack.meta.exposedParameters) {
        const node = graph[p.nodeId];
        if (!node || !node.inputs) continue;
        const up = inputs.find((i) => i.key === p.key);
        let v: unknown = up ? up.uploadedAs : j.req.params?.[p.key];
        if (v === undefined && UPLOAD_TYPES.has(p.type)) v = undefined; // leave the graph's own file
        if (isSeedParam(p) && (v === undefined || v === null || v === -1)) {
          v = Math.floor(Math.random() * 2 ** 32);
          seeds[p.key] = v as number;
        }
        if (v !== undefined) node.inputs[p.field] = v;
        params[p.key] = node.inputs[p.field];
      }
      const models: { node: string; classType: string; field: string; file: string }[] = [];
      for (const [nid, n] of Object.entries(graph)) {
        for (const [f, val] of Object.entries(n.inputs ?? {})) {
          if (typeof val === 'string' && MODEL_FILE_RX.test(val)) models.push({ node: nid, classType: n.class_type ?? '', field: f, file: val });
        }
      }

      // 3. Socket first, then the prompt: ComfyUI routes `executing`/`progress` only to the client_id
      //    that submitted, and a fast graph can finish before a late socket would have joined.
      const clientId = randomUUID();
      const ws = await this.openSocket(`ws://${m.address}:${lane.port}/ws?clientId=${clientId}`);
      let done!: () => void; let fail!: (e: RunError) => void;
      const finished = new Promise<void>((res, rej) => { done = res; fail = rej; });
      finished.catch(() => { /* observed below */ });
      j.cancel = () => fail(new RunError('cancel', 'cancelled'));
      ws.addEventListener('message', (ev: MessageEvent) => {
        if (typeof ev.data !== 'string') return; // binary = live previews
        let msg: { type?: string; data?: Record<string, unknown> };
        try { msg = JSON.parse(ev.data); } catch { return; }
        const d = msg.data ?? {};
        if (j.promptId && d.prompt_id && d.prompt_id !== j.promptId) return;
        if (msg.type === 'progress' && typeof d.value === 'number' && typeof d.max === 'number' && d.max > 0) {
          j.progress = Math.min(1, d.value / d.max); this.opts.onChange?.('jobs');
        } else if ((msg.type === 'executing' && d.node === null && d.prompt_id) || msg.type === 'execution_success') {
          done();
        } else if (msg.type === 'execution_error') {
          fail(new RunError('workflow', `ComfyUI: ${String(d.exception_message ?? 'execution error').slice(0, 200)}`));
        } else if (msg.type === 'execution_interrupted') {
          fail(new RunError(j.cancelRequested ? 'cancel' : 'drop', 'interrupted'));
        }
      });
      ws.addEventListener('close', () => fail(new RunError('drop', 'machine connection closed')));
      ws.addEventListener('error', () => fail(new RunError('drop', 'machine connection error')));
      // Belt and braces: the machine may vanish without a TCP close (cable pulled). The discovery
      // poll marks it gone; this notices within a second.
      const watch = setInterval(() => { const mm = this.machines.get(m.id); if (!mm || !mm.online) fail(new RunError('drop', 'machine gone')); }, 1000);

      try {
        const r = await http(`${base}/prompt`, {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ prompt: graph, client_id: clientId }), timeoutMs: 30_000,
        }).catch((e) => { throw new RunError('drop', `prompt: ${e.message}`); });
        if (!r.ok) {
          let why = `${r.status}`;
          try { const b = await r.json() as { error?: { message?: string } }; why = b.error?.message ?? why; } catch { /* keep status */ }
          throw new RunError('workflow', `ComfyUI refused the graph: ${why}`);
        }
        j.promptId = (await r.json() as { prompt_id: string }).prompt_id;
        j.state = 'running'; this.opts.onChange?.('jobs');
        if (j.cancelRequested) throw new RunError('cancel', 'cancelled');
        await finished;
      } finally {
        clearInterval(watch);
        try { ws.close(); } catch { /* gone */ }
      }

      // 4. Results → files. /history names them; /view serves the bytes.
      j.state = 'fetching'; this.opts.onChange?.('jobs');
      const hr = await http(`${base}/history/${encodeURIComponent(j.promptId!)}`).catch((e) => { throw new RunError('drop', `history: ${e.message}`); });
      const hist = await hr.json() as Record<string, { outputs?: Record<string, unknown> }>;
      const outs = collectOutputs(hist[j.promptId!]?.outputs ?? {}, j.pack.meta.artlux?.outputs);
      if (!outs.length) throw new RunError('workflow', 'the run produced no output file');
      fs.mkdirSync(j.dest, { recursive: true });
      const short = j.id.slice(0, 8);
      for (let i = 0; i < outs.length; i++) {
        const o = outs[i];
        const q = new URLSearchParams({ filename: o.filename, subfolder: o.subfolder, type: o.type });
        const vr = await http(`${base}/view?${q}`, { timeoutMs: 300_000 }).catch((e) => { throw new RunError('drop', `view: ${e.message}`); });
        if (!vr.ok) throw new RunError('drop', `view ${vr.status}`);
        const bytes = Buffer.from(await vr.arrayBuffer());
        const file = path.join(j.dest, `${j.workflowId}_${short}_${i}${path.extname(o.filename) || '.bin'}`);
        fs.writeFileSync(file, bytes);
        // §9.6: every generated asset carries its provenance beside it.
        const sidecar = {
          artluxProvenance: 1,
          generator: 'ArtLux AI farm (ComfyUI via ComfyQ)',
          createdAt: new Date().toISOString(),
          workflow: { id: j.workflowId, name: j.pack.meta.title || j.pack.meta.name || j.workflowId, apiFile: path.basename(j.pack.apiPath), apiSha256: j.pack.apiSha256 },
          models,
          license: j.pack.meta.license ?? j.pack.meta.licence ?? null,
          machine: { id: m.id, name: m.name, hostname: m.hostname, address: m.address, comfyPort: lane.port, gpu: m.gpu ?? null },
          params, seeds,
          inputs: inputs.map(({ key, file, sha256 }) => ({ key, file, sha256 })),
          output: { file: path.basename(file), sha256: sha256(bytes), node: o.node, comfyFilename: o.filename },
          job: { id: j.id, batch: j.batchId, promptId: j.promptId, attempt: j.attempts, ms: Date.now() - t0 },
        };
        fs.writeFileSync(`${file}.gen.json`, JSON.stringify(sidecar, null, 2));
        j.outputs.push(file);
      }
      j.progress = 1;
      this.finish(j, 'done');
    } catch (e) {
      const err = e instanceof RunError ? e : new RunError('drop', (e as Error)?.message ?? String(e));
      if (err.kind === 'cancel' || j.cancelRequested) { this.finish(j, 'cancelled'); return; }
      if (err.kind === 'drop') {
        this.markGone(m.id);
        if (j.attempts <= MAX_RETRIES) {
          this.opts.log('job.requeue', { job: j.id, machine: m.id, attempt: j.attempts, why: err.message });
          j.state = 'queued'; j.machineId = null; j.lane = undefined; j.promptId = undefined; j.progress = 0; j.cancel = undefined; j.outputs = [];
          this.opts.onChange?.('jobs');
          return;
        }
      }
      this.finish(j, 'failed', err.message);
    }
  }

  private openSocket(url: string): Promise<WebSocket> {
    return new Promise((resolve, reject) => {
      let ws: WebSocket;
      try { ws = new WebSocket(url); } catch (e) { reject(new RunError('drop', `ws: ${(e as Error).message}`)); return; }
      const t = setTimeout(() => { try { ws.close(); } catch { /* */ } reject(new RunError('drop', 'ws: connect timeout')); }, 5000);
      ws.addEventListener('open', () => { clearTimeout(t); resolve(ws); }, { once: true });
      ws.addEventListener('error', () => { clearTimeout(t); reject(new RunError('drop', 'ws: connect failed')); }, { once: true });
    });
  }
}
