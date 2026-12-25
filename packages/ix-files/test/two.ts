// Run by files.test.ts: another program that works on the same folder. Puts its number behind those in room.json, `times` times.
import { readFolder, writeFolder } from '../src/index.ts';

const [dir, times] = [process.argv[2]!, Number(process.argv[3])];
for (let n = 0; n < times;) {
  const base = await readFolder(dir), text = `${base['room.json']} ${process.pid}`;
  // Never a half: the two files are always of the same write.
  if (base['project.json'] !== `after ${base['room.json']}`) throw new Error(`mixed: ${JSON.stringify(base)}`);
  if (!(await writeFolder(dir, { ...base, 'room.json': text, 'project.json': `after ${text}` }, base, false)).changed.length) n++;
}
