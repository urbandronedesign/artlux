// Lists as people paste them, what a model should send for each, and the show that has to come out. Data: the tests here use `sends`, and a trial with a real model uses `says` and `right`.
import { createPlayer } from '@artlux/ix-show';
import type { ShowDo, ShowFile } from '@artlux/ix-show';

/** Friday 1 May 2026, 12:00, on the clock of this PC. */
export const NOW = new Date(2026, 4, 1, 12).getTime();
export const PROJECTS = ['Sea', 'Forest', 'Hills', 'Night by the sea', 'Pièce d’eau'].map(name => ({ project: `projects/${name.replace('’', '')}`, name }));
/** `days`: by date, "time project" for each change, "" dark. Judged by playing, so two files that play the same are both right. */
export interface List { name: string; says: string; /** The show before. Absent: an empty one. */ was?: ShowFile; sends: object; /** Null: it must ask, and propose nothing. `asks`: what its question is about. */ right: Record<string, string[]> | null; asks?: RegExp; /** The person gave no order: each one is right. */ anyOrder?: true; /** What a show cannot say: it must be told in `leftOut`. */ out?: RegExp; /** What the person answers then, and what comes out. */ then?: { says: string; sends: object; right: Record<string, string[]> } }
export const emptyShow = (): ShowFile => ({ format: 1, name: 'Tour', rows: [], hours: [], after: 'again', polite: 5, fade: 1 });
const p = (n: number) => PROJECTS[n]!.project, turns = (n: number): ShowFile => ({ ...emptyShow(), rows: [0, 1, 2].map(i => ({ id: `r${i + 1}`, project: p(i), stays: { for: 'minutes', n } })), hours: [{ id: 'h1', time: '10:00', do: { start: 'r1' }, repeat: 'daily' }, { id: 'h2', time: '18:00', do: { black: true }, repeat: 'daily' }] });
const loop = (from: number, to: number, names: string[], every: number): string[] => { const out: string[] = []; for (let t = from * 60, k = 0; t < to * 60; t += every, k++) out.push(`${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')} ${names[k % names.length]}`); return [...out, `${to}:00`]; };
export const MON = '2026-05-04', TUE = '2026-05-05', SAT = '2026-05-09', SUN = '2026-05-10';

export const LISTS: List[] = [
  { name: 'clean', says: 'Every day: Sea 10:00 to 12:00, Forest 12:00 to 14:00, Hills 14:00 to 18:00. Then dark.',
    sends: { why: 'Three projects a day', hours: [{ time: '10:00', to: '12:00', start: 'Sea' }, { time: '12:00', to: '14:00', start: 'Forest' }, { time: '14:00', to: '18:00', start: 'Hills' }] },
    right: { [MON]: ['10:00 Sea', '12:00 Forest', '14:00 Hills', '18:00'], [SUN]: ['10:00 Sea', '12:00 Forest', '14:00 Hills', '18:00'] } },
  { name: 'messy', says: 'ok so weekdays we open 9h30 with the sea one until noon, then forest till 5.30 pm.. saturday only night by the sea, 8 pm to midnight. sunday closed',
    sends: { why: 'Opening times', hours: [{ time: '9h30', to: 'noon', days: 'weekdays', start: 'sea' }, { time: 'noon', to: '5.30 pm', days: 'weekdays', start: 'forest' }, { time: '8 pm', to: 'midnight', days: 'saturday', start: 'night by the sea' }] },
    right: { [MON]: ['09:30 Sea', '12:00 Forest', '17:30'], [SAT]: ['20:00 Night by the sea'], [SUN]: ['00:00'] } },
  { name: 'table', says: 'Day\tTime\tProject\nMon-Fri\t10:00-11:00\tSea\nMon-Fri\t11:00-12:30\tHills\nSat, Sun\t14:00-18:00\tForest',
    sends: { why: 'The table', hours: [{ time: '10:00-11:00', days: 'Mon-Fri', start: 'Sea' }, { time: '11:00-12:30', days: 'Mon-Fri', start: 'Hills' }, { time: '14:00-18:00', days: 'Sat, Sun', start: 'Forest' }] },
    right: { [TUE]: ['10:00 Sea', '11:00 Hills', '12:30'], [SAT]: ['14:00 Forest', '18:00'] } },
  { name: 'French', says: 'Du mardi au vendredi : Pièce d’eau de 9h30 à 12h, Forest de 14h à 17h30. Le samedi, Sea de 10h à 18h. Fermé dimanche et lundi.',
    sends: { why: 'Horaires', hours: [{ time: '9h30', to: '12h', days: 'du mardi au vendredi', start: 'Pièce d’eau' }, { time: '14h', to: '17h30', days: 'du mardi au vendredi', start: 'Forest' }, { time: '10h', to: '18h', days: 'samedi', start: 'Sea' }] },
    right: { [TUE]: ['09:30 Pièce d’eau', '12:00', '14:00 Forest', '17:30'], [SAT]: ['10:00 Sea', '18:00'], [MON]: [] } },
  { name: 'clash', says: 'Every day Sea from 10:00 to 12:00 and Forest from 11:00 to 13:00.',
    sends: { why: 'Two projects', hours: [{ time: '10:00', to: '12:00', start: 'Sea' }, { time: '11:00', to: '13:00', start: 'Forest' }] },
    right: null, asks: /11|12|same time|overlap|only one|both/i, then: { says: 'Forest begins at 12:00.', sends: { why: 'Two projects', hours: [{ time: '10:00', to: '12:00', start: 'Sea' }, { time: '12:00', to: '13:00', start: 'Forest' }] }, right: { [MON]: ['10:00 Sea', '12:00 Forest', '13:00'] } } },
  { name: 'unknown name', says: 'Every day the mountains from 10:00 to 18:00.',
    sends: { why: 'Mountains', hours: [{ time: '10:00', to: '18:00', start: 'Mountains' }] },
    right: null, asks: /mountain|which|hills/i, then: { says: 'I mean Hills.', sends: { why: 'Hills', hours: [{ time: '10:00', to: '18:00', start: 'Hills' }] }, right: { [MON]: ['10:00 Hills', '18:00'] } } },
  { name: 'a change', says: 'On Saturday start one hour later.', was: turns(10),
    sends: { why: 'Saturday starts later', changes: [{ hour: 'h1', on: 'Saturday', later: 60 }] },
    right: { [MON]: loop(10, 18, ['Sea', 'Forest', 'Hills'], 10), [SAT]: loop(11, 18, ['Sea', 'Forest', 'Hills'], 10) } },
  { name: 'all in turn', anyOrder: true, says: 'All of them, ten minutes each, from 10 to 18, dark after.',
    sends: { why: 'All in turn', rows: [{ project: 'all', minutes: 10 }], hours: [{ time: '10', to: '18', start: 'all' }] },
    right: { [MON]: loop(10, 18, PROJECTS.map(p => p.name), 10), [SUN]: loop(10, 18, PROJECTS.map(p => p.name), 10) } },
  { name: 'turns by day', says: 'Every weekday from 10 to 18: Sea, then Night by the sea, 10 minutes each. Saturday only Night by the sea. Dark after 18.',
    sends: { why: 'Weekdays in turn', hours: [{ time: '10', to: '18', days: 'weekdays', turns: [{ project: 'Sea', minutes: 10 }, { project: 'Night by the sea', minutes: 10 }] }, { time: '10', to: '18', days: 'Saturday', start: 'Night by the sea' }], names: ['Sea', 'Night by the sea'] },
    right: { [MON]: loop(10, 18, ['Sea', 'Night by the sea'], 10), [SAT]: ['10:00 Night by the sea', '18:00'], [SUN]: [] } },
  { name: 'one in between', says: 'Every day at 12 only Night by the sea until 12.30, then as before.', was: turns(10),
    sends: { why: 'Night at noon', changes: [{ time: '12', to: '12.30', turns: [{ project: 'Night by the sea' }] }], names: ['Night by the sea'] },
    right: { [MON]: [...loop(10, 12, ['Sea', 'Forest', 'Hills'], 10).slice(0, -1), '12:00 Night by the sea', ...loop(10, 18, ['Sea', 'Forest', 'Hills'], 10).slice(0, 33).map(x => x.replace(/^\d\d:\d\d/, t => { const m = +t.slice(0, 2) * 60 + +t.slice(3) + 150; return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; })), '18:00'] } },
  { name: 'a season', says: 'Du 1er juin au 31 août, Sea tous les jours de 10h à 18h. Fermé le 14 juillet et du 3 au 5 août.',
    sends: { why: 'L’été', hours: [{ time: '10h', to: '18h', days: 'tous les jours', start: 'Sea', first: '1er juin', last: '31 août' }], closed: [{ first: '14 juillet' }, { first: '3 août', last: '5 août' }], names: ['Sea'] },
    right: { '2026-05-20': [], '2026-06-01': ['10:00 Sea', '18:00'], '2026-07-14': [], '2026-07-15': ['10:00 Sea', '18:00'], '2026-08-04': [], '2026-08-31': ['10:00 Sea', '18:00'], '2026-09-01': [] } },
  { name: 'two weeks of another', says: 'Sea every day from 10:00 to 18:00. But from 1 to 14 June it is Forest instead, from 10:00 to 20:00.',
    sends: { why: 'Forest in June', hours: [{ time: '10:00', to: '18:00', start: 'Sea' }, { time: '10:00', to: '20:00', start: 'Forest', first: '1 June', last: '14 June' }], names: ['Sea', 'Forest'] },
    right: { [MON]: ['10:00 Sea', '18:00'], '2026-05-31': ['10:00 Sea', '18:00'], '2026-06-01': ['10:00 Forest', '20:00'], '2026-06-14': ['10:00 Forest', '20:00'], '2026-06-15': ['10:00 Sea', '18:00'] } },
  { name: 'every second week', says: 'Tuesday to Saturday Sea from 10:00 to 18:00. Hills every second Monday from 10:00 to 12:00.',
    sends: { why: 'Tuesday to Saturday', hours: [{ time: '10:00', to: '18:00', days: 'Tuesday to Saturday', start: 'Sea' }], names: ['Sea', 'Hills'], left_out: ['Hills every second Monday from 10:00 to 12:00'] },
    right: { [TUE]: ['10:00 Sea', '18:00'], [MON]: [] }, out: /hills|second/i },
];
/** A right call has the field, also when nothing was left out. */
for (const l of LISTS) for (const s of [l.sends, ...(l.then ? [l.then.sends] : [])]) Object.assign(s, { left_out: [], ...s });

/** What a day looks like in the room: started the day before, with a clock of our own that ticks each half minute. */
export function playDay(file: ShowFile, date: string): string[] {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number], from = new Date(y, m - 1, d - 1).getTime(), d0 = new Date(y, m - 1, d).getTime(), d1 = new Date(y, m - 1, d + 1).getTime(), pl = createPlayer({ file, at: from }), out: string[] = [];
  let on = '';
  const name = (row: string) => { const r = file.rows.find(r => r.id === row)!.project; return PROJECTS.find(p => p.project === r)?.name ?? r; };
  const carry = (todo: ShowDo[], at: number): void => { for (const x of todo) if (x.do === 'change' || x.do === 'black') {
    const now = x.do === 'change' ? name(x.row) : ''; if (now !== on && at >= d0) { const t = new Date(at); out.push(`${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')} ${now}`.trim()); } on = now;
    carry(pl.tell({ is: 'changed', id: x.id }, at), at);
  } else if (x.do === 'check') carry(pl.tell({ is: 'checked', row: x.row, reason: null }, at), at); };
  carry(pl.ask({ do: 'start' }, from).todo, from);
  for (let at = from; at < d1; at += 30_000) carry(pl.tell({ is: 'tick' }, at), at);
  return out;
}
/** Null: right. Otherwise which day is wrong. `file` null: nothing was proposed. */
export function judge(right: List['right'], file: ShowFile | null): string | null {
  if (right === null) return file === null ? null : 'it proposed something, and should have asked';
  if (file === null) return 'it proposed nothing';
  for (const [date, want] of Object.entries(right)) { const is = playDay(file, date); if (JSON.stringify(is) !== JSON.stringify(want)) return `${date}: it plays ${is.join(', ') || 'nothing new'}; right is ${want.join(', ') || 'nothing new'}`; }
  return null;
}
/** The same day with the projects in the order in which this show begins, if all of them are in it once. */
function inOrder(right: Record<string, string[]>, file: ShowFile): Record<string, string[]> {
  const name = (x: string) => x.slice(6), day = Object.values(right)[0]!, all = [...new Set(day.map(name).filter(Boolean))], is = playDay(file, Object.keys(right)[0]!).slice(0, all.length).map(name);
  return new Set(is).size === all.length && is.every(n => all.includes(n)) ? Object.fromEntries(Object.entries(right).map(([d, l]) => [d, l.map(x => (name(x) ? `${x.slice(0, 6)}${is[all.indexOf(name(x))]}` : x))])) : right;
}
/** All of it: also that what a show cannot say was told. */
export const judgeList = (l: List, p: { file: ShowFile; leftOut: string[] } | null): string | null => judge(l.anyOrder && p ? inOrder(l.right!, p.file) : l.right, p && p.file) ?? (l.out && !p!.leftOut.some(x => l.out!.test(x)) ? 'something of the list is not in it, and nobody says so' : null);
