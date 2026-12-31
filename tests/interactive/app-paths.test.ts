// Places of files in the middle of a sentence. node --test tests/interactive/app-paths.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pathsIn } from '../../src/interactive/renderer/paths.ts';
/** Processor time of this process, in ms: what others do on the PC does not count, slow code does. */
const cpu = () => { const u = process.cpuUsage(); return (u.user + u.system) / 1000; };
const of = (t: string) => pathsIn(t).map(w => { assert.ok(t.slice(w.at, w.at + w.length).includes(w.path)); return w.path; });

test('a path in a sentence, with spaces, quotes or a full stop behind it', () => {
  assert.deepEqual(of('Play D:\\films\\tide.mp4 on the left wall'), ['D:\\films\\tide.mp4']);
  assert.deepEqual(of('joue C:\\Mes films\\la marée.mp4, puis "D:\\b c\\x.mov".'), ['C:\\Mes films\\la marée.mp4', 'D:\\b c\\x.mov']);
  assert.deepEqual(of('use /home/me/sea level.webp and ~/a/b.glb.'), ['/home/me/sea level.webp', '~/a/b.glb']);
  assert.deepEqual(of('file:///C:/a%20b/x.png'), ['file:///C:/a%20b/x.png']); assert.deepEqual(of('all of D:\\films, please'), ['D:\\films']); assert.deepEqual(of('"D:\\my films" now'), ['D:\\my films']);
  // As Windows copies it, with signs that also end a sentence.
  assert.deepEqual(of('"D:\\films\\sea (1)"'), ['D:\\films\\sea (1)']); assert.deepEqual(of('"D:\\films\\l\'été.mp4"'), ['D:\\films\\l\'été.mp4']); assert.deepEqual(of("use '/home/me/l'a b.png' now"), ["/home/me/l'a b.png"]);
  // Not usable, or no end: found all the same, so that it does not go to a model.
  assert.deepEqual(of('D:/films/Jan/x and /home/jan/films/x or /home/jan/notes.pdf.'), ['D:/films/Jan/x', '/home/jan/films/x', '/home/jan/notes.pdf']);
  // It is found, so that the app can say why it does not take it.
  assert.deepEqual(of('\\\\server\\share\\x.mp4'), ['\\\\server\\share\\x.mp4']); assert.deepEqual(of('D:/films/a.MP4'), ['D:/films/a.MP4']);
});
test('words stay words', () => { for (const t of ['yes and/or no', 'at 10:30, 1/2 of it', 'https://example.org/a/b.mp4', 'tide.mp4 on the wall', 'puck 1/2.mp4', 'the ratio 16:9\nnew line', 'assets/sea.mp4', 'a: b', 'send /table/start', "l'eau, c'est bleu"]) assert.deepEqual(of(t), [], t); });
test('many letters are read quickly', () => { const t = cpu(); pathsIn('C:\\'.repeat(2600)); pathsIn('/a'.repeat(4000)); pathsIn('"/a/'.repeat(2000)); pathsIn('D:\\a b '.repeat(1100)); pathsIn('x'.repeat(200_000)); assert.ok(cpu() - t < 1000, `${cpu() - t} ms`); });
