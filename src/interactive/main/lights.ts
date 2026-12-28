// The lamps: the library of ArtLux Show (resources/fixture-library), read only when somebody looks for one, and the serial ports of this PC, asked only when somebody looks for a box.
import { execFile } from 'node:child_process';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { LightProfile } from '@artlux/ix-contracts';
import type { LampRow } from '@artlux/ix-canvas/room';
import { ownRow } from './own-lamps.ts';
import type { OwnLamp } from './own-lamps.ts';

const json = async (path: string): Promise<unknown[]> => { const v: unknown = JSON.parse(await readFile(path, 'utf8')); if (!Array.isArray(v)) throw new Error('not a list'); return v; };
/** `own`: what the person added. It wins over the library by its id, as in ArtLux Show, and is looked at again each time. */
export function createLamps(root: string, own: () => Promise<Map<string, OwnLamp>> = async () => new Map()) {
  let index: Promise<LampRow[]> | null = null;
  const shipped = (): Promise<LampRow[]> => index ??= json(join(root, 'index.json')).then(l => l as LampRow[], e => { index = null; console.error('[lamps]', e); return []; });
  return {
    async list(): Promise<LampRow[]> { const [rows, mine] = await Promise.all([shipped(), own()]); return [...[...mine.values()].map(ownRow), ...rows.filter(r => !mine.has(r.id))]; },
    async get(id: unknown): Promise<LightProfile | null> {
      const mine = typeof id === 'string' ? (await own()).get(id) : undefined; if (mine) return mine;
      // The id becomes the name of a file.
      const maker = typeof id === 'string' ? id.split('/')[0]! : '';
      if (!/^[a-z0-9][a-z0-9-]*$/i.test(maker)) return null;
      return (await json(join(root, `${maker}.json`)).catch(() => []) as LightProfile[]).find(p => p.id === id) ?? null;
    },
  };
}

/** `HKEY_…\SERIALCOMM`: a line for each port that a driver has made. */
export const portsIn = (text: string): string[] => [...new Set([...text.matchAll(/REG_SZ\s+(COM\d+)\s*$/gm)].map(m => m[1]!))].sort((a, b) => Number(a.slice(3)) - Number(b.slice(3)));
/** Those of a USB plug. On a Mac each stands there twice, and only `cu` opens without waiting for a modem. */
export const portsOf = (names: readonly string[], platform: string): string[] => names.filter(n => (platform === 'darwin' ? /^cu\.(usb|wch|SLAB)/i : /^tty(USB|ACM)\d+$/).test(n)).sort().map(n => `/dev/${n}`);
/** Their names only: nothing is opened. */
export function serialPorts(): Promise<string[]> {
  if (process.platform !== 'win32') return readdir('/dev').then(l => portsOf(l, process.platform), () => []);
  return new Promise(ok => execFile('reg', ['query', 'HKLM\\HARDWARE\\DEVICEMAP\\SERIALCOMM'], { windowsHide: true, timeout: 5000 }, (e, out) => ok(e ? [] : portsIn(out))));
}
/** What may stand as a port: typed by hand, or found. */
export const isPort = (v: unknown): v is string => typeof v === 'string' && /^(COM\d{1,3}|\/dev\/[\w.-]{1,80})$/i.test(v);
