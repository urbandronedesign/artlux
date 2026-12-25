// The inside of the closed test (code-node.md §3): one piece of code that nobody has accepted runs here once, for three seconds of its own time.
// It shares this page, so nothing that this page says is believed (main.ts). The page has no origin, no file and no network: it only has the port.
import { SHADER_MATERIAL, THREE_CODE } from '@artlux/ix-contracts';
import type { Picture, Value } from '@artlux/ix-contracts';
import type { SceneFiles } from '../assets.ts';
import type { CodeText } from '../code.ts';
import { endsOf, whereIn } from '../file.ts';
import type { SceneAbout } from '../file.ts';
import { Studio } from '../studio.ts';
import type { StudioOut, Told } from '../studio.ts';
import type { TryScene } from './say.ts';

const STEP = 50, PICTURE_AT = 2000, END = 3000, EACH_END = 3, WIDE = 512, READY_MS = 9000, STILL_MS = 2500, SLOW_MS = 50;
const FILE = 'code:root/code-test', CARD = 'assets/the test picture.png', KEY = '0/test';

/** A picture for each input that wants one: bars and a circle, so that one sees which way up it is. */
async function card(): Promise<Uint8Array> {
  const c = new OffscreenCanvas(640, 360), g = c.getContext('2d')!;
  ['#d8d8d8', '#d8c020', '#20c0d0', '#20b040', '#c030b0', '#d03020', '#2040c0', '#181818'].forEach((f, i) => { g.fillStyle = f; g.fillRect(i * 80, 0, 80, 360); });
  g.fillStyle = '#ffffff'; g.beginPath(); g.arc(320, 180, 90, 0, 7); g.fill();
  g.fillStyle = '#101010'; g.beginPath(); g.moveTo(320, 110); g.lineTo(370, 230); g.lineTo(270, 230); g.fill();
  return new Uint8Array(await (await c.convertToBlob()).arrayBuffer());
}
const rest = (ms = 0) => new Promise(q => setTimeout(q, ms));

/** `read`: a file of the project, from the page around this one. */
export async function run(s: TryScene, read: SceneFiles['read']): Promise<{ ok: boolean; problems: { text: string; line?: number }[]; image?: ImageBitmap; outputs: Record<string, Value> }> {
  const files: SceneFiles = { list: null, read: async f => (f === CARD ? card() : read(f)) };
  const problems: { text: string; line?: number }[] = [], outputs: Record<string, Value> = {};
  let bad = false;
  const say = (text: string, line?: number, wrong = true) => { bad ||= wrong; if (problems.length < 30 && !problems.some(p => p.text === text)) problems.push({ text, ...(line !== undefined && { line }) }); };
  const thrown = (e: unknown) => { const at = whereIn((e as Error | null)?.stack, FILE).match(/line (\d+)$/)?.[1]; say(e instanceof Error ? e.message : String(e), at === undefined ? undefined : Number(at)); };
  // A fault of writing is said by the host, with its line.
  addEventListener('error', e => { if (!(e.error instanceof SyntaxError)) thrown(e.error ?? e.message); }); addEventListener('unhandledrejection', e => thrown(e.reason));

  const three = s.use === THREE_CODE, canvas = document.createElement('canvas'), text: CodeText = { space: s.space, code: s.code, width: s.width, height: s.height, pins: JSON.stringify({ inputs: s.inputs, outputs: s.outputs, events: s.events }) };
  canvas.width = canvas.height = 16;
  const studio = new Studio(canvas, files, { strict: true });
  let lost = false;
  canvas.addEventListener('webglcontextlost', () => { lost = true; });
  const first = Object.fromEntries(s.inputs.map(i => [i.name, i.kind === 'picture' ? { kind: 'image', file: CARD } satisfies Picture : i.value ?? null])) as Record<string, Value>;
  // A thing or a material has no picture of its own: it is shown alone, a material on a ball.
  const thing = three ? s.space === 'Table' ? 'entity' as const : null : s.use === SHADER_MATERIAL ? 'material' as const : null, size = { Width: s.width, Height: s.height };
  const image = (t: number, more: Record<string, Value>): StudioOut => {
    const told: Told = { run: 0, node: 'test', use: s.use, in: { ...first, ...more }, set: three ? {} : { ...size, Code: s.code }, since: 0, ...(three && { code: { file: FILE, width: s.width, height: s.height } }) };
    studio.told([told], []);
    const out = studio.image({ t, seed: 1, table: { width: 1660, height: 934 }, pucks: [], see: thing ? [] : [KEY], run: [], ...(thing && { look: [{ id: KEY, ref: { kind: 'ref', of: thing, run: 0, node: 'test' }, size: WIDE }] }) }), given = Object.entries(more)[0];
    for (const g of out.gave) Object.assign(outputs, g.values);
    for (const p of out.problems) say(given ? `${p.text} That is with ${given[0]} = ${typeof given[1] === 'object' ? JSON.stringify(given[1]) : String(given[1])}.` : p.text, p.line, p.level === 'error');
    return out;
  };
  /** The card works beside us: only who reads something from it knows that it has finished. */
  const finish = () => { const g = studio.renderer.getContext(); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(4)); };

  if (three) { studio.codesAre(new Map([[FILE, text]])); await studio.load([FILE]); }
  for (const began = performance.now(); ;) {
    const out = image(0, {});
    // A film that follows a clock of its own never stands still, and that is no fault.
    if (bad || lost || !out.waiting.length && (out.still || performance.now() - began > STILL_MS)) break;
    if (performance.now() - began > READY_MS) { say(`It was not ready after ${READY_MS / 1000} s.`); break; }
    await rest(10);
  }
  let picture: ImageBitmap | undefined;
  const slow: number[] = [];
  for (let t = 0; t <= PICTURE_AT && !bad && !lost; t += STEP) {
    const began = performance.now(), out = image(t, {});
    finish(); slow.push(performance.now() - began);
    if (t === PICTURE_AT) {
      const from = out.pictures.get(KEY);
      if (!from) say('It gives no picture.');
      else {
        const k = Math.min(1, WIDE / Math.max(from.width, from.height)), w = Math.max(1, Math.round(from.width * k)), h = Math.max(1, Math.round(from.height * k)), c = document.createElement('canvas'), g = c.getContext('2d')!;
        // Much smaller in one step would leave fine lines out.
        const big = Math.min(from.width, w * 2), high = Math.min(from.height, h * 2);
        studio.show(big, high, [{ from, x: 0, y: 0, width: big, height: high }]);
        c.width = w; c.height = h; g.imageSmoothingQuality = 'high'; g.drawImage(canvas, 0, 0, w, h);
        picture = await createImageBitmap(c);
      }
    }
    await rest();
  }
  // Each input at its two ends, one after the other: that is where a division by nothing hides.
  if (!bad && !lost) {
    const kinds = { inputs: s.inputs } as unknown as SceneAbout;
    let t = PICTURE_AT;
    for (const more of [...endsOf(kinds).flatMap(e => Array.from({ length: EACH_END }, () => e)), {}, {}]) { t += STEP; image(Math.min(t, END + t / 1000), more); if (lost) break; await rest(); }
    finish(); await rest(50);
  }
  if (lost) say('The graphics card gave up: a shader is far too heavy, or a loop in it never ends.');
  const middle = slow.sort((a, b) => a - b)[slow.length >> 1] ?? 0;
  if (!bad && middle > SLOW_MS) say(`It is slow: one image takes ${Math.round(middle)} ms here, and 60 in a second need 16.`, undefined, false);
  for (const o of s.outputs) if (!bad && o.kind !== 'event' && !Object.hasOwn(outputs, o.name)) say(`Its output "${o.name}" was never set. Write out('${o.name}', …) in update().`, undefined, false);
  return { ok: !bad && !lost, problems, ...(picture && { image: picture }), outputs };
}
