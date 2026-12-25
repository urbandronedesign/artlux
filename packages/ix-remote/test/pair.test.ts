import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CLOSED, DEVICES, Pairing, type Kept } from '../src/pair.ts';
import { adapters, near } from '../src/where.ts';

const make = (kept: unknown = { pin: '1234', locked: false, wrong: 0, devices: [] }) => { let t = 1000, last: Kept | undefined; const p = new Pairing(kept, k => { last = k; }, () => t); return { p, go: (ms: number) => { t += ms; }, kept: () => last }; };

test('the right PIN gives a token; what is kept holds only its hash, and still knows the phone after a restart', () => {
  const a = make(), r = a.p.pair('1234', 'iPhone', 'a'); assert.ok(r.ok && r.token!.length >= 43); assert.ok(!JSON.stringify(a.kept()).includes(r.token!));
  const again = make(a.kept()).p; assert.equal(again.who(r.token!)?.name, 'iPhone'); assert.equal(again.who('x'), null); assert.equal(again.who(null), null); assert.equal(again.who(a.kept()!.devices[0]!.hash), null);
  const b = a.p.pair('1234', 'iPhone', 'a'); assert.ok(b.ok && b.token !== r.token); assert.equal(a.p.who(b.token!)?.name, 'iPhone 2');
  assert.ok(a.p.pair('1234', '<b>x\n', 'a').ok); assert.equal(a.kept()!.devices[2]!.name, 'bx');
});
test('five tries for each address, then a wait that grows; the right PIN does not count while one waits', () => {
  const { p, go } = make(); for (let i = 4; i >= 0; i--) assert.deepEqual(p.pair('0000', '', 'a'), { ok: false, why: 'wrong', left: i });
  assert.deepEqual(p.pair('1234', '', 'a'), { ok: false, why: 'wait', seconds: 60 }); assert.ok(p.pair('1234', '', 'b').ok);
  go(60_001); for (let i = 0; i < 5; i++) p.pair('0000', '', 'a'); assert.deepEqual(p.pair('1234', '', 'a'), { ok: false, why: 'wait', seconds: 120 }); go(120_001); assert.ok(p.pair('1234', '', 'a').ok);
});
test('from many addresses: 20 in ten minutes, and 50 in all until the PC makes a new PIN, also over a restart', () => {
  const { p, go, kept } = make(); let n = 0; for (let i = 0; i < 400; i++) { const r = p.pair('0000', '', `a${i}`); if (!r.ok && r.why === 'wrong') n++; if (i === 25) { assert.equal(n, 20); assert.equal(p.state, 'wait'); } go(20_000); }
  assert.equal(n, CLOSED); assert.equal(p.state, 'closed'); assert.deepEqual(p.pair('1234', '', 'z'), { ok: false, why: 'closed' }); const q = make(kept()); assert.equal(q.p.state, 'closed'); const pin = q.p.kept.pin; q.p.newPin(); assert.notEqual(q.p.kept.pin, pin); assert.ok(q.p.pair(q.p.kept.pin, '', 'z').ok);
});
test('nonsense as a PIN, and nonsense that was kept', () => {
  const { p } = make(); for (const x of [null, 1234, ['1234'], { a: 1 }, '1234 ', '', undefined]) assert.equal(p.pair(x, 5, String(x)).ok, false);
  for (const x of [null, 5, { pin: 7, devices: [{ id: 1 }, null, { id: 'a', name: 'b', hash: 'zz' }] }]) { const k = make(x).p.kept; assert.match(k.pin, /^\d{4}$/); assert.deepEqual(k.devices, []); }
});
test('as many phones as there is room for; a disk that refuses is said', () => {
  const { p } = make(); for (let i = 0; i < DEVICES; i++) assert.ok(p.pair('1234', 'x', 'a').ok); assert.deepEqual(p.pair('1234', 'x', 'a'), { ok: false, why: 'full' }); p.kick(p.kept.devices[0]!.id); assert.ok(p.pair('1234', 'x', 'a').ok); p.kick(); assert.equal(p.kept.devices.length, 0);
  const bad = new Pairing(null, () => { throw new Error('full'); }); assert.match(bad.problem!, /PIN again/); assert.ok(bad.pair(bad.kept.pin, '', 'a').ok);
});
test('networks: the real ones first, no address without a router, and who is near', () => {
  const v4 = (address: string, netmask = '255.255.255.0', internal = false) => ({ address, netmask, family: 'IPv4' as const, mac: '', internal, cidr: null }), a = adapters({ 'Some VPN': [v4('10.8.0.2')], 'Wi-Fi': [v4('192.168.0.10')], Ethernet: [v4('169.254.3.4'), v4('203.0.113.7')], Loopback: [v4('127.0.0.1', '255.0.0.0', true)] });
  assert.deepEqual(a.map(x => [x.name, x.address, x.virtual]), [['Ethernet', '203.0.113.7', false], ['Wi-Fi', '192.168.0.10', false], ['Some VPN', '10.8.0.2', true]]);
  for (const x of ['192.168.7.7', '::ffff:10.1.1.1', '127.0.0.1', '::1', '203.0.113.200', '172.31.0.1']) assert.ok(near(x, a), x); for (const x of ['203.0.114.1', '8.8.8.8', '172.32.0.1', '2001:db8::1', '']) assert.ok(!near(x, a), x);
});
