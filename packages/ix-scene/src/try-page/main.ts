// The closed test. This page is ours: the code runs in a frame inside of it that has no origin (scene.ts), and reaches neither this page nor a file. What the frame says is only what `heard` lets through, and the picture is written here.
import { THREE_CODE } from '@artlux/ix-contracts';
import { answerFile } from '../link-parts.ts';
import type { Asked } from '../link-parts.ts';
import { askFiles, openPort } from '../page-port.ts';
import { createGiver } from './giver.ts';
import type { TryScene } from './say.ts';

const HELLO = 'ix-try-hello', PORT = 'ix-try-port', WIDE = 512, AFTER = 2;
type In = { kind: 'scene'; scene: TryScene } | Parameters<ReturnType<typeof askFiles>['answered']>[0];
type Done = { kind: 'done'; ok?: unknown; problems?: unknown; outputs?: unknown; image?: unknown };

function inside(): void {
  const post = openPort(HELLO, PORT, m => hear(m as In)), files = askFiles(m => post(m));
  const hear = (m: In) => {
    if (m.kind !== 'scene') { files.answered(m); return; }
    // Only the frame needs three.js.
    void import('./scene.ts').then(x => x.run(m.scene, files.read)).catch((e: unknown) => ({ ok: false, problems: [{ text: e instanceof Error ? e.message : String(e) }] })).then((r: object & { image?: ImageBitmap }) => post({ kind: 'done', ...r }, r.image ? [r.image] : []));
  };
}

/** Pixels are all that is taken: they are drawn here, looked at here, and written as PNG here. */
function picture(x: unknown, s: TryScene): { png?: string; text?: string } {
  if (!(x instanceof ImageBitmap) || !x.width || !x.height || x.width > WIDE || x.height > WIDE) return {};
  const { width: w, height: h } = x, c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true })!;
  c.width = w; c.height = h; g.drawImage(x, 0, 0); x.close();
  const px = g.getImageData(0, 0, w, h).data, three = s.use === THREE_CODE, thing = three ? s.space === 'Table' : s.use !== 'artlux/shader@1'; let seen = false, other = false;
  for (let i = 0; i < px.length && !(seen && other); i += 4) { seen ||= px[i + 3]! > 2; other ||= Math.abs(px[i]! - px[0]!) + Math.abs(px[i + 1]! - px[1]!) + Math.abs(px[i + 2]! - px[2]!) + Math.abs(px[i + 3]! - px[3]!) > 6; }
  const text = !seen ? `The picture is empty after ${AFTER} seconds: one sees NOTHING.${three ? ' Does each thing hang in the group that layer() gives back: group.add(mesh)? Then: its size, its place, its light.' : ''}` : !other && !thing ? `The picture has only one colour after ${AFTER} seconds.` : undefined;
  g.globalCompositeOperation = 'destination-over'; g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
  return { png: c.toDataURL('image/png').split(',')[1], ...(text && { text }) };
}
function around(): void {
  const f = document.createElement('iframe');
  let port: MessagePort | null = null, heard: (m: Asked | Done) => void = () => {};
  const opened = new Promise<void>(yes => {
    // One port, for the first who asks: that is our own page, before it has any code.
    addEventListener('message', e => { if (port || e.data !== HELLO || e.source !== f.contentWindow) return; const c = new MessageChannel(); port = c.port1; port.onmessage = x => heard(x.data as Asked | Done); f.contentWindow!.postMessage(PORT, '*', [c.port2]); yes(); });
  });
  f.setAttribute('sandbox', 'allow-scripts'); f.src = './index.html?scene'; document.body.append(f);
  const tryCode = async (s: TryScene): Promise<unknown> => {
    await opened;
    const read = createGiver(JSON.stringify(s)), files = { list: async () => [], read }, done = await new Promise<Done>(yes => {
      heard = m => { if (m?.kind === 'read') void answerFile(files, m, (a, give = []) => port!.postMessage(a, give)); else if (m?.kind === 'done') { heard = () => {}; yes(m); } };
      port!.postMessage({ kind: 'scene', scene: s });
    });
    f.remove();
    // Its shape is looked at once more by whoever asked (say.ts).
    const { png, text } = picture(done.image, s);
    return { ok: done.ok === true, problems: [...text ? [{ text }] : [], ...Array.isArray(done.problems) ? done.problems as unknown[] : []], outputs: done.outputs, ...(png && { png }) };
  };
  Object.assign(window, { opened, tryCode });
}
if (parent === window) around(); else inside();
