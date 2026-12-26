// A client of scripts/ix-mcp-eyes.mts, as a script plays it: it calls the tools, counts what they cost, and writes down the talk.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
export const rgb = (h: string) => ({ r: parseInt(h.slice(1, 3), 16) / 255, g: parseInt(h.slice(3, 5), 16) / 255, b: parseInt(h.slice(5, 7), 16) / 255 });
export function openClient(title: string, sub = '') {
  const i = process.argv.indexOf('--out'), out = i < 0 ? null : join(process.argv[i + 1]!, sub), dir = mkdtempSync(join(tmpdir(), 'ix-sketch-')), piece = join(dir, 'piece'); if (out) mkdirSync(out, { recursive: true });
  const server = spawn(process.execPath, [join(root, 'scripts/ix-mcp-eyes.mts'), piece, '--new', title], { stdio: ['pipe', 'pipe', 'inherit'], windowsHide: true }), waits = new Map<number, (m: any) => void>(); let ids = 0;
  createInterface({ input: server.stdout }).on('line', l => { const m = JSON.parse(l); waits.get(m.id)?.(m); waits.delete(m.id); });
  const ask = (method: string, params: object) => new Promise<any>(q => { const id = ++ids; waits.set(id, q); server.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`); });
  const spent = { calls: 0, sent: 0, letters: 0, pictures: 0, bytes: 0, tokens: 0 }, table: string[] = []; let shots = 0, talk = '';
  async function call(name: string, args: object, how: 'ok' | 'no' = 'ok'): Promise<{ text: string; png: Buffer | null }> {
    const at = Date.now(), m = await ask('tools/call', { name, arguments: args }); assert.ok(m.result, JSON.stringify(m.error)); const text = m.result.content[0].text as string, img = m.result.content[1], png = img ? Buffer.from(img.data, 'base64') : null;
    assert.equal(m.result.isError, how === 'no', `${name}: ${text}`); const size = png?.[0] === 0x89 ? [png.readUInt32BE(16), png.readUInt32BE(20)] : png ? [0, 0] : null;
    spent.calls++; spent.sent += JSON.stringify(args).length; spent.letters += text.length; if (png && size) { spent.pictures++; spent.bytes += png.length; spent.tokens += Math.round(size[0]! * size[1]! / 750); }
    table.push(`${String(spent.calls).padStart(2)} ${name.padEnd(8)} ${String(JSON.stringify(args).length).padStart(5)} sent ${String(text.length).padStart(5)} back ${png ? `${size![0]} x ${size![1]}, ${Math.round(png.length / 1000)} KB` : ''} ${((Date.now() - at) / 1000).toFixed(1)} s`);
    if (out && png) writeFileSync(join(out, `${String(++shots).padStart(2, '0')}-${name}.${png[0] === 0x89 ? 'png' : 'jpg'}`), png); talk += `\n>>> ${name} ${JSON.stringify(args)}\n${text}\n`; if (out) writeFileSync(join(out, 'talk.txt'), talk);
    return { text, png };
  }
  const edit = async (why: string, edits: object[]) => { const rev = /rev (\w+)/.exec((await call('look', { at: ['room'] })).text)![1]; return call('edit', { rev, why, edits }); };
  /** What the person does, not the assistant: no tool writes a file. */
  const put = (file: string, bytes: Uint8Array) => { const at = join(piece, file); mkdirSync(dirname(at), { recursive: true }); writeFileSync(at, bytes); };
  const end = async () => { server.stdin.end(); await Promise.race([new Promise(q => server.once('exit', q)), new Promise(q => setTimeout(q, 8000))]); if (server.exitCode === null) server.kill(); rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); };
  return { ask, call, edit, put, end, spent, table, out };
}
const num = String.raw`(-?[\d.]+)`;
const from = (t: string) => { const m = new RegExp(`x from ${num} to ${num}, y from ${num} to ${num}`).exec(t)!; return { x0: +m[1]!, x1: +m[2]!, y0: +m[3]!, y1: +m[4]! }; };
/** How far the part is from the same place of the whole picture, 0 to 255 in the middle, both looked at in 60 x 34 fields. */
export function apart(whole: { text: string; png: Buffer | null }, part: { text: string; png: Buffer | null }): number {
  const a = PNG.sync.read(whole.png!), b = PNG.sync.read(part.png!), W = from(whole.text), P = from(part.text), mean = (i: PNG, x0: number, y0: number, x1: number, y1: number, c: number) => { let s = 0, n = 0; for (let y = Math.max(0, Math.floor(y0)); y < Math.min(i.height, Math.max(y1, Math.floor(y0) + 1)); y++) for (let x = Math.max(0, Math.floor(x0)); x < Math.min(i.width, Math.max(x1, Math.floor(x0) + 1)); x++) { s += i.data[(y * i.width + x) * 4 + c]!; n++; } return s / Math.max(1, n); };
  let sum = 0; const px = (x: number) => (P.x0 + (P.x1 - P.x0) * x / 60 - W.x0) / (W.x1 - W.x0) * a.width, py = (y: number) => (P.y0 + (P.y1 - P.y0) * y / 34 - W.y0) / (W.y1 - W.y0) * a.height;
  for (let y = 0; y < 34; y++) for (let x = 0; x < 60; x++) for (let c = 0; c < 3; c++) sum += Math.abs(mean(a, px(x), py(y), px(x + 1), py(y + 1), c) - mean(b, x / 60 * b.width, y / 34 * b.height, (x + 1) / 60 * b.width, (y + 1) / 34 * b.height, c)); return sum / (60 * 34 * 3);
}
