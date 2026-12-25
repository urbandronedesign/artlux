// Two native engines on one PC take the graphics card and the lamps from each other, and one of them may be playing for somebody: then a test does not begin.
import { spawnSync } from 'node:child_process';
export function alone(): void {
  if (process.platform !== 'win32') return;
  const r = spawnSync('tasklist', ['/FI', 'IMAGENAME eq artlux-engine.exe', '/FO', 'CSV', '/NH'], { encoding: 'utf8', windowsHide: true });
  if (r.status !== 0 || /artlux-engine/i.test(r.stdout)) { console.log(`Another native engine runs, or nobody can tell: this test waits for no one, start it later.\n${r.stdout.trim()}`); process.exit(3); }
}
