import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clockLater, dateParts, dateText, daysLater, NOON, weekdayOf } from '@artlux/ix-contracts';

test('each day of 500 years: the same as the calendar of JavaScript, forwards and back', () => {
  const DAY = 86_400_000, from = Date.UTC(1800, 0, 1); let s = '1800-01-01';
  for (let k = 0; k < 182_700; k++) {
    const d = new Date(from + k * DAY), said = d.toISOString().slice(0, 10); if (s !== said || weekdayOf(s) !== (d.getUTCDay() || 7)) assert.fail(`${s} is ${said}`);
    const p = dateParts(s)!; if (dateText(p.year, p.month, p.day) !== s) assert.fail(s); s = daysLater(s, 1);
  }
  assert.equal(daysLater(s, -182_700), '1800-01-01');
});
test('what is no date', () => {
  for (const v of ['2026-02-29', '2026-02-30', '2026-13-01', '2026-00-10', '2026-01-00', '2026-04-31', '2026-1-1', '31.12.2026', '', null, undefined, 20261231]) assert.equal(dateParts(v), null, String(v));
  assert.deepEqual(dateParts('2024-02-29'), { year: 2024, month: 2, day: 29 });
});
test('the wall goes over midnight, over the end of a month, a leap day and the year', () => {
  const late = (date: string) => ({ ms: 86_399_000, day: weekdayOf(date), date });
  for (const [a, b] of [['2026-12-31', '2027-01-01'], ['2028-02-28', '2028-02-29'], ['2027-02-28', '2027-03-01'], ['2026-04-30', '2026-05-01']] as const) assert.deepEqual(clockLater(late(a), 2000), { ms: 1000, day: weekdayOf(b), date: b });
  assert.deepEqual(clockLater({ ms: 1000, day: 1, date: '2027-01-04' }, -2000), { ms: 86_399_000, day: 7, date: '2027-01-03' });
  assert.deepEqual(clockLater({ ms: 86_399_500, day: 7 }, 1000), { ms: 500, day: 1 }, 'a clock without a date gets none');
  assert.equal(weekdayOf(NOON.date!), NOON.day);
});
