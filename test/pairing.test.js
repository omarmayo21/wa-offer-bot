import test from 'node:test';
import assert from 'node:assert/strict';
import { startQrPage } from '../src/qrpage.js';
import { createSync } from '../src/sync.js';

function fakeAccount() {
  const a = { label: 'main', status: 'waiting-for-scan', number: '', qr: '', asks: 0, code: '', codeAt: 0 };
  a.requestCode = async (n) => {
    const d = String(n).replace(/\D/g, '');
    if (!/^\d{8,15}$/.test(d)) throw new Error('bad number');
    if (++a.asks > 3) throw new Error('Too many code requests. Wait 10 minutes.');
    a.code = 'ABCD1234'; a.codeAt = Date.now();
  };
  a.activeCode = () => (a.code && Date.now() - a.codeAt < 120000 ? a.code : '');
  return a;
}

test('pairing page: token gate, code request, rate limit', async () => {
  const acc = fakeAccount();
  const port = 39000 + Math.floor(Math.random() * 500);
  const cfg = { qrHost: '0.0.0.0', qrPort: port, inDocker: true, qrToken: 'secret-token' };
  const srv = startQrPage({ config: cfg, manager: { accounts: new Map([['main', acc]]) }, log: { info() {}, error() {} } });
  await new Promise((r) => setTimeout(r, 200));
  const base = `http://127.0.0.1:${port}`;
  assert.equal((await fetch(base + '/')).status, 404);
  assert.equal((await fetch(base + '/?t=wrong')).status, 404);
  assert.equal((await fetch(base + '/pair?t=wrong', { method: 'POST', body: 'label=main&number=201001234567' })).status, 404);
  assert.equal((await fetch(base + '/health')).status, 200);
  let html = await (await fetch(base + '/?t=secret-token')).text();
  assert.match(html, /Get pairing code/);
  const post = (n) => fetch(base + '/pair?t=secret-token', { method: 'POST', body: `label=main&number=${n}`, redirect: 'manual' });
  assert.equal((await post('201001234567')).status, 303);
  html = await (await fetch(base + '/?t=secret-token')).text();
  assert.match(html, /ABCD-1234/);
  const bad = await post('12');
  assert.match(bad.headers.get('location'), /m=bad/);
  await post('201001234567'); await post('201001234567');
  const lim = await post('201001234567');
  assert.match(decodeURIComponent(lim.headers.get('location')), /Too many/);
  acc.codeAt = Date.now() - 130000;
  html = await (await fetch(base + '/?t=secret-token')).text();
  assert.doesNotMatch(html, /ABCD-1234/);
  srv.close();
});

test('QR page refuses to start publicly without a token', () => {
  const srv = startQrPage({ config: { qrHost: '0.0.0.0', qrPort: 39999, inDocker: true, qrToken: '' }, manager: { accounts: new Map() }, log: { info() {}, error() {} } });
  assert.equal(srv, null);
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

test('web chat: token gated, relays to the engine, no engine reply leaks without token', async () => {
  const port = 39500 + Math.floor(Math.random() * 400);
  const seen = [];
  const srv = startQrPage({ config: { qrHost: '0.0.0.0', qrPort: port, inDocker: true, qrToken: 'tk' }, manager: { accounts: new Map() }, log: { info() {}, error() {} }, chat: async (t) => { seen.push(t); return ['رد: ' + t]; } });
  await new Promise((r) => setTimeout(r, 200));
  const base = `http://127.0.0.1:${port}`;
  assert.equal((await fetch(base + '/chat')).status, 404);
  assert.equal((await fetch(base + '/chat?t=no', { method: 'POST', body: 'text=hi' })).status, 404);
  assert.deepEqual(seen, []);
  const r = await fetch(base + '/chat?t=tk', { method: 'POST', body: 'text=' + encodeURIComponent('<b>hi</b>'), redirect: 'manual' });
  assert.equal(r.status, 303);
  const html = await (await fetch(base + '/chat?t=tk')).text();
  assert.deepEqual(seen, ['<b>hi</b>']);
  assert.match(html, /&lt;b&gt;hi&lt;\/b&gt;/);
  assert.match(html, /رد:/);
  srv.close();
});
