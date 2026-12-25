// A show without an app: the real rules, projects that do not exist, and phones that nobody holds. `?show`: none is open. `?show=full`: three projects and a remote.
import { useEffect, useMemo, useReducer } from 'react';
import { checkShow, createPlayer, newShow } from '@artlux/ix-show';
import type { Player, ShowDo, ShowEvent, ShowFile } from '@artlux/ix-show';
import type { RemoteSide, ShowSide } from '../src/index.ts';

const NAMES = ['Night by the sea', 'Autumn table', 'The forest quiz', 'Old piece'], pathOf = (n: string) => `projects/${n}`, HUES = [205, 25, 135, 0];
const face = (project: string) => { const h = HUES[NAMES.indexOf(project.slice(9))] ?? 0; return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="160" height="90"><linearGradient id="g" x2="0" y2="1"><stop stop-color="hsl(${h} 60% 18%)"/><stop offset="1" stop-color="hsl(${h + 20} 55% 50%)"/></linearGradient><rect width="160" height="90" fill="url(#g)"/></svg>`)}`; };
/** It looks like a code, and leads nowhere. */
const code = (seed: number) => { let d = ''; for (let y = 0; y < 25; y++) for (let x = 0; x < 25; x++) { const eye = (a: number, b: number) => { const r = Math.max(Math.abs(x - a), Math.abs(y - b)); return r <= 4 ? r !== 2 && r !== 4 : null; }, e = eye(3, 3) ?? eye(21, 3) ?? eye(3, 21); if (e ?? ((x * 7 + y * 13 + x * y * seed) % 5 < 2)) d += `M${x + 4} ${y + 4}h1v1h-1z`; } return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 33 33"><rect width="33" height="33" fill="#fff"/><path d="${d}"/></svg>`)}`; };
const FULL: ShowFile = { ...newShow('Summer at the museum'), rows: [{ id: 'sea', project: pathOf(NAMES[0]!), stays: { for: 'minutes', n: 20 } }, { id: 'autumn', project: pathOf(NAMES[1]!), stays: { for: 'visits', n: 3 } }, { id: 'quiz', project: pathOf(NAMES[2]!), stays: { for: 'signal' }, fade: 2 }],
  hours: [{ id: 'morning', time: '09:00', repeat: 'daily', do: { start: 'sea' } }, { id: 'noon', time: '14:00', repeat: 'weekly', days: [3, 6], do: { start: 'quiz' } }, { id: 'night', time: '18:00', repeat: 'daily', do: { black: true } }] };

function create(full: boolean, changed: () => void) {
  let player: Player | null = null, added = 0, pin = '4821', on = false, here = false, locked = false, devices = [{ id: 'p1', name: 'Phone of the front desk', here: true }, { id: 'p2', name: 'Tablet', here: false }];
  const asked: unknown[] = [], ok = { ok: true } as const, say = () => { side = build(); changed(); };
  const does = (l: ShowDo[]) => { for (const d of l) if (d.do === 'change' || d.do === 'black') setTimeout(() => tell(d.do === 'change' && d.project.endsWith(NAMES[3]!) ? { is: 'failed', id: d.id, reason: 'its project was made by a newer version of the app' } : { is: 'changed', id: d.id }), 400); else if (d.do === 'check') setTimeout(() => tell({ is: 'checked', row: d.row, reason: d.project.endsWith(NAMES[3]!) ? 'it was made by a newer version of the app' : null })); };
  const tell = (e: ShowEvent) => { if (!player) return; const was = player.now().rev; does(player.tell(e, Date.now())); if (player.now().rev !== was) say(); };
  const open = async (file: ShowFile) => { player = createPlayer({ file, at: Date.now() }); say(); return ok; };
  const fixed: Omit<ShowSide, 'now' | 'remote'> = {
    ask: async a => { asked.push(a); if (!player) return { ok: false, reason: 'No show is open' }; if (a.do === 'edit') { const c = checkShow(a.file); if (!c.ok) return c; } const r = player.ask(a, Date.now()); does(r.todo); say(); return r.answer; },
    make: () => open(newShow('My show')), open: () => open(FULL), close: async () => { player = null; say(); return ok; },
    addProject: async () => { const name = NAMES[added++ % NAMES.length]!; return { ok: true, project: pathOf(name), ...(added % 2 === 0 && { copied: true as const }) }; },
    edit: async row => { asked.push({ do: 'open', row }); return ok; }, picture: face,
  };
  const remote: RemoteSide['do'] = async a => { asked.push(a); if (a.do === 'on') on = a.on; else if (a.do === 'lock') locked = a.on; else if (a.do === 'pin') pin = String(1000 + (Number(pin) * 7 + 13) % 9000); else if (a.do === 'here') here = a.on; else devices = devices.filter(d => d.id !== a.device); say(); return ok; };
  const build = (): ShowSide => ({ ...fixed, now: player?.now() ?? null, remote: { on, ...(here && !on && { here: 'http://127.0.0.1:8790/' }), locked, pin, devices, asks: true, ways: [{ name: 'Wi-Fi', address: 'http://192.0.2.10:8790', qr: code(3) }, { name: 'Ethernet', address: 'http://198.51.100.4:8790', qr: code(5) }, { name: 'Office VPN', address: 'http://203.0.113.7:8790', qr: code(7), vpn: true }], do: remote } });
  let side = build();
  if (full) void open(FULL);
  return { get: () => side, tell, asked };
}
export function useShow(params: URLSearchParams): ShowSide | undefined {
  const [, again] = useReducer((n: number) => n + 1, 0), it = useMemo(() => (params.has('show') ? create(params.get('show') !== '', again) : null), [params]);
  useEffect(() => { if (!it) return; Object.assign(window, { show: it }); const h = setInterval(() => it.tell({ is: 'tick' }), 500); return () => clearInterval(h); }, [it]);
  return it?.get();
}
