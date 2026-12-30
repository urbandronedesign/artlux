// The program that plays patches of Pure Data (native/pd-sound): started with the first patch, ended when none has played for a while. It has a sound card of its own, so Mute, volume, Delay, the output and Blackout are told to it too.
// What it is given was checked before (ix-contracts/pd.ts), and here once more: this is the last door before a patch runs.
import { spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { patchText, readPatch } from '@artlux/ix-contracts';
import type { PatchOrder, SoundOut } from '../preload/bridge.ts';

const REST_MS = 20_000, MOST = 32;
export interface PdSoundOptions { /** Where the program may be: the first one that is there. */ places: string[]; /** Nobody may hear it: a test. */ silent: boolean; tell(wrong: Record<string, string>): void; /** A test puts a program of its own here. */ start?(at: string, args: string[]): ChildProcess }
type Playing = Extract<PatchOrder, { do: 'play' }>;
const n = (v: unknown, a: number, b: number, or: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : or);

export function createPdSound(o: PdSoundOptions) {
  let child: ChildProcess | null = null, folder: string | null = null, rest: ReturnType<typeof setTimeout> | undefined, tries = 0, over = false, out: SoundOut | null = null, dark = 1;
  /** After a crash: the wait before the next start, or no next start any more. Without them each batch of orders would start the program at once. */
  let again: ReturnType<typeof setTimeout> | undefined, gone = false;
  /** Of each: all that it was told, for a program that has to begin again. */
  const live = new Map<string, Playing & { code: string }>(); let wrong: Record<string, string> = {};
  const say = (x: object) => { if (child?.stdin?.writable) child.stdin.write(`${JSON.stringify(x)}\n`); };
  const fault = (key: string, text: string | null) => { if ((wrong[key] ?? null) === text) return; const { [key]: _, ...others } = wrong; wrong = text === null ? others : { ...others, [key]: text }; o.tell(wrong); };
  const master = (ms = 20) => { if (out) say({ do: 'master', volume: (out.mute ? 0 : out.volume) * dark, ms, delay: Math.max(0, out.delay) / 1000 }); };
  const fileOf = (code: string) => { folder ??= mkdtempSync(join(tmpdir(), 'artlux-patches-')); mkdirSync(folder, { recursive: true }); const f = join(folder, `${createHash('sha256').update(code).digest('hex').slice(0, 24)}.pd`); if (!existsSync(f)) writeFileSync(f, patchText(code)); return f; };
  const tell = (m: Playing & { code: string }, pins = m.pins) => say({ do: 'play', id: m.id, patch: fileOf(m.code), channels: m.channels, volume: m.volume, pan: m.pan, around: m.around, pins });
  /** Something is new, a patch or the output: it may be well now, so it is tried at once, with all tries again. */
  const afresh = () => { clearTimeout(again); again = undefined; tries = 0; if (gone) { gone = false; fault('', null); } };
  function begin(): void {
    if (child || over || again || gone) return; const at = o.places.find(p => existsSync(p)); if (!at) { fault('', 'cannot be heard: the part of the app that plays Pure Data is not on this PC'); return; }
    const args = ['host', ...(o.silent ? ['--silent'] : [])], c = child = o.start?.(at, args) ?? spawn(at, args, { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true }), born = Date.now();
    c.stdin!.on('error', () => { /* It is gone: `ended` knows. */ });
    const ended = () => { if (child !== c) return; child = null; if (over || !live.size) return; tries = Date.now() - born > 30_000 ? 0 : tries + 1; if (tries > 5) { gone = true; fault('', 'cannot be heard: the program that plays Pure Data ends again and again'); } else again = setTimeout(() => { again = undefined; if (live.size) begin(); }, 200 * tries); };
    c.once('error', ended); c.once('exit', ended);
    createInterface({ input: c.stdout! }).on('line', l => {
      let m: { is?: string; id?: string; why?: string }; try { m = JSON.parse(l); } catch { return; }
      if (m.is === 'ready') fault('', null); else if (m.is === 'card') fault('', `cannot be heard: ${m.why ?? 'no sound output'}`); else if (m.is === 'wrong') { const it = live.get(String(m.id)); if (it) fault(it.code, String(m.why).slice(0, 300)); }
    });
    if (out?.name) say({ do: 'device', name: out.name }); master(0); for (const m of live.values()) tell(m);
  }
  const end = () => { const c = child; child = null; if (c) { c.stdin!.end('{"do":"end"}\n'); setTimeout(() => c.kill(), 1500).unref(); } };
  return {
    orders(l: unknown) {
      if (over || !Array.isArray(l)) return;
      for (const x of l.slice(0, 500) as (Partial<Playing> & { do?: string; fade?: unknown; pin?: unknown })[]) {
        if (!x || typeof x.id !== 'string' || x.id.length > 400) continue;
        if (x.do === 'play') {
          const had = live.get(x.id); if (!had && (typeof x.code !== 'string' || live.size >= MOST)) continue; const code = had?.code ?? x.code!, r = readPatch(code); if (r.wrong) continue;
          const pins = Object.fromEntries(Object.entries(x.pins ?? {}).filter(([k, v]) => r.pins.some(p => p.to === k) && Number.isFinite(v))), m = { do: 'play' as const, id: x.id, code, channels: r.channels, volume: n(x.volume, 0, 1, 0), pan: n(x.pan, -1, 1, 0), around: typeof x.around === 'number' && Number.isFinite(x.around) ? x.around : null, pins: { ...had?.pins, ...pins } };
          if (!had) { fault(code, null); afresh(); } live.set(x.id, m); if (child) tell(m, pins);
        } else if (x.do === 'hit' && live.has(x.id) && readPatch(live.get(x.id)!.code).pins.some(p => p.to === x.pin)) say({ do: 'hit', id: x.id, pin: x.pin });
        else if (x.do === 'stop' && live.delete(x.id)) say({ do: 'stop', id: x.id, fade: n(x.fade, 0.02, 60, 0.6) });
      }
      clearTimeout(rest); if (live.size) begin(); else if (child) rest = setTimeout(end, REST_MS);
    },
    sound(s: SoundOut) { const other = out && out.name !== s.name; out = { ...s }; if (other) { say({ do: 'device', name: s.name }); afresh(); if (live.size) begin(); } master(); },
    hush(to: number, ms: number) { dark = to; master(Math.max(20, ms)); },
    /** The window was loaded again: nothing of before may sound on. */
    silence() { this.orders([...live.keys()].map(id => ({ do: 'stop', id, fade: 0.3 }))); },
    stop() { if (over) return; over = true; clearTimeout(rest); clearTimeout(again); end(); if (folder) try { rmSync(folder, { recursive: true, force: true }); } catch { /* The system clears it. */ } },
  };
}
