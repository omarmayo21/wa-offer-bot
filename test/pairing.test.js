import test from 'node:test';
import assert from 'node:assert/strict';
import { createSync } from '../src/sync.js';

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startDashboard } from '../src/dashboard.js';
import { createStore } from '../src/store.js';

function setup(over = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'd-'));
  const config = { dataDir: dir, accounts: ['main', 'bb'], dryRunDefault: true, timezone: 'Africa/Cairo', capFor: () => 10, qrHost: '0.0.0.0', qrPort: 39000 + Math.floor(Math.random() * 900), qrToken: 'tok', dashboardPassword: 'pw-123', ...over };
  const store = createStore(config);
  const acc = (label, status) => ({ label, status, number: '', qr: '', requestCode: async (n) => { if (!/^\d{8,15}$/.test(String(n))) throw new Error('bad number'); acc.asked = n; }, activeCode: () => '' });
  const manager = { accounts: new Map([['main', acc('main', 'connected')], ['bb', acc('bb', 'waiting-for-scan')]]) };
  const sender = { cap: () => 10, usedToday: () => 0, pending: () => 0, pendingTotal: () => 0, cancelAll: () => 0 };
  const seen = [];
  const engine = { card: () => null };
  const srv = startDashboard({ config, manager, store, sender, engine, notices: [], log: { info() {}, error() {} }, chat: async (t, m) => { seen.push(m || t); return ['ok: ' + (m || t)]; } });
  return { config, store, srv, seen, base: `http://127.0.0.1:${config.qrPort}`, manager };
}
const cookieOf = (r) => (r.headers.get('set-cookie') || '').split(';')[0];
const post = (base, p, body, cookie) => fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json', 'x-requested-with': 'dash', cookie }, body: JSON.stringify(body) });

test('dashboard: token + password gates, api needs a session', async () => {
  const { srv, base, seen } = setup();
  await new Promise((r) => setTimeout(r, 200));
  assert.equal((await fetch(base + '/')).status, 404, 'no token');
  assert.equal((await fetch(base + '/?t=bad')).status, 404);
  assert.equal((await fetch(base + '/health')).status, 200);
  assert.equal((await fetch(base + '/api/state')).status, 401);
  assert.equal((await post(base, '/api/chat', { text: 'hi' })).status, 401);
  assert.deepEqual(seen, []);
  assert.match(await (await fetch(base + '/?t=tok')).text(), /type="password"/);
  const bad = await fetch(base + '/login?t=tok', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'password=nope', redirect: 'manual' });
  assert.equal(bad.status, 401);
  assert.equal((await fetch(base + '/login?t=bad', { method: 'POST', body: 'password=pw-123', redirect: 'manual' })).status, 404, 'token needed even with right password');
  const ok = await fetch(base + '/login?t=tok', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'password=pw-123', redirect: 'manual' });
  assert.equal(ok.status, 303);
  const ck = cookieOf(ok);
  assert.match(ok.headers.get('set-cookie'), /HttpOnly/);
  assert.match(await (await fetch(base + '/', { headers: { cookie: ck } })).text(), /Sent log/);
  const st = await (await fetch(base + '/api/state', { headers: { cookie: ck } })).json();
  assert.equal(st.dryRun, true, 'dry-run is on by default');
  assert.deepEqual(st.accounts.map((a) => a.name), ['My Business', 'B&B']);
  assert.equal(st.accounts[1].statusText, 'Needs pairing');
  assert.equal((await fetch(base + '/api/state', { headers: { cookie: 'sid=' + 'a'.repeat(48) } })).status, 401);
  assert.equal((await fetch(base + '/api/chat', { method: 'POST', headers: { cookie: ck }, body: '{}' })).status, 400, 'csrf header required');
  srv.close();
});

test('dashboard: login is locked after 5 wrong passwords', async () => {
  const { srv, base } = setup();
  await new Promise((r) => setTimeout(r, 200));
  const bad = () => fetch(base + '/login?t=tok', { method: 'POST', body: 'password=x', redirect: 'manual' });
  for (let i = 0; i < 5; i++) assert.equal((await bad()).status, 401);
  assert.equal((await bad()).status, 429);
  const good = await fetch(base + '/login?t=tok', { method: 'POST', body: 'password=pw-123', redirect: 'manual' });
  assert.equal(good.status, 429, 'even the right password is refused while locked');
  srv.close();
});

test('dashboard: refuses to start without token or password', () => {
  assert.equal(setup({ qrToken: '' }).srv, null);
  assert.equal(setup({ dashboardPassword: '' }).srv, null);
});

test('dashboard: chat, names, caps, pairing, dry-run, offers', async () => {
  const { srv, base, seen, store } = setup();
  await new Promise((r) => setTimeout(r, 200));
  const ok = await fetch(base + '/login?t=tok', { method: 'POST', body: 'password=pw-123', redirect: 'manual' });
  const ck = cookieOf(ok);
  assert.equal((await post(base, '/api/chat', { text: 'from B&B send X to 01012345678' }, ck)).status, 200);
  await post(base, '/api/chat/confirm', {}, ck);
  assert.deepEqual(seen, ['from B&B send X to 01012345678', 'confirm']);
  assert.equal((await post(base, '/api/account', { label: 'bb', name: 'Bulk 1', cap: 40 }, ck)).status, 200);
  assert.equal(store.settings.accountNames.bb, 'Bulk 1');
  assert.equal(store.settings.caps.bb, 40);
  assert.equal((await post(base, '/api/account', { label: 'bb', name: 'my business', cap: 40 }, ck)).status, 400, 'duplicate name');
  assert.equal((await post(base, '/api/account', { label: 'bb', name: 'X', cap: 9999 }, ck)).status, 400);
  assert.equal((await post(base, '/api/pair', { label: 'bb', number: '12' }, ck)).status, 400);
  assert.equal((await post(base, '/api/pair', { label: 'bb', number: '201001234567' }, ck)).status, 200);
  assert.equal((await post(base, '/api/dry', { on: false }, ck)).status, 200);
  assert.equal(store.settings.dryRun, false);
  assert.equal((await post(base, '/api/project', { name: 'Murooj', price: '2M', location: 'Cairo', deadline: '1 Jan', details: '', phrasing: 'hi {name}' }, ck)).status, 200);
  const p = store.projects()[0];
  assert.equal(p.phrasing, 'hi {name}');
  assert.equal((await post(base, '/api/project', { id: p.id, name: 'Murooj 2', price: '3M' }, ck)).status, 200);
  assert.equal(store.projects().length, 1);
  assert.equal(store.projects()[0].name, 'Murooj 2');
  assert.equal((await post(base, '/api/project/image', { id: p.id, mime: 'image/png', data: Buffer.from('x').toString('base64') }, ck)).status, 200);
  assert.equal((await post(base, '/api/project/image', { id: p.id, mime: 'text/html', data: 'eA==' }, ck)).status, 400);
  const r = await fetch(base + '/media/' + p.id + '/' + store.projects()[0].images[0], { headers: { cookie: ck } });
  assert.equal(r.status, 200);
  assert.equal((await fetch(base + '/media/' + p.id + '/' + store.projects()[0].images[0])).status, 401);
  assert.equal((await fetch(base + '/media/..%2F..%2Fsettings.json', { headers: { cookie: ck } })).status, 404);
  srv.close();
});

test('sync fails loudly: alert once per streak, token expiry warning, recovery', async () => {
  let ok = false; const msgs = [];
  const exp = 'Wed, 20 Dec 2026 00:00:00 UTC';
  const t0 = Date.parse('2026-12-15T00:00:00Z');
  const fake = async (url, o = {}) => {
    const h = { get: (k) => (k === 'github-authentication-token-expiration' ? '2026-12-25 15:00:51 UTC' : null) };
    if (o.method === 'PUT') return ok ? { ok: true, status: 200, headers: h, json: async () => ({ content: { sha: 'x' } }) } : { ok: false, status: 401, headers: h };
    return { ok: false, status: 404, headers: h };
  };
  const fs = await import('node:fs'); const os = await import('node:os'); const path = await import('node:path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'w-')); fs.writeFileSync(path.join(dir, 'a'), '1');
  let clock = t0;
  const s = createSync({ config: { dataDir: dir, sync: { token: 't', repo: 'o/r', path: 'b', key: 'k', intervalMs: 1e6 } }, log: { info() {}, error() {} }, fetchImpl: fake, now: () => clock });
  const notify = async (m) => { msgs.push(m); return true; };
  await s.restore();
  await assert.rejects(s.save(true), /rejected the backup token/);
  await s.check(notify);
  assert.equal(msgs.filter((m) => /Backup failed/.test(m)).length, 1);
  assert.equal(msgs.filter((m) => /expires in/.test(m)).length, 1);
  await s.check(notify);
  assert.equal(msgs.length, 2, 'no repeat alerts the same day');
  ok = true;
  await s.save(true); await s.check(notify);
  assert.ok(msgs.some((m) => /works again/.test(m)));
  clock += 86400000; await s.check(notify);
  assert.equal(msgs.filter((m) => /expires in/.test(m)).length, 2, 'expiry warning repeats daily');
});
