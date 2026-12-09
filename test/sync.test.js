import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pack, unpack, encrypt, decrypt, createSync } from '../src/sync.js';

test('encrypt/decrypt round trip and wrong key fails', () => {
  const b = Buffer.from('hello سر');
  assert.equal(decrypt(encrypt(b, 'k1'), 'k1').toString(), 'hello سر');
  assert.throws(() => decrypt(encrypt(b, 'k1'), 'k2'));
});

test('pack/unpack keeps files', () => {
  const a = fs.mkdtempSync(path.join(os.tmpdir(), 'a-')), b = fs.mkdtempSync(path.join(os.tmpdir(), 'b-'));
  fs.mkdirSync(path.join(a, 'auth/main'), { recursive: true });
  fs.writeFileSync(path.join(a, 'auth/main/creds.json'), '{"x":1}');
  assert.equal(unpack(pack(a), b), 1);
  assert.equal(fs.readFileSync(path.join(b, 'auth/main/creds.json'), 'utf8'), '{"x":1}');
});

test('save then restore through a fake GitHub API', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 's-')), dir2 = fs.mkdtempSync(path.join(os.tmpdir(), 's2-'));
  fs.writeFileSync(path.join(dir, 'f.txt'), 'data');
  let stored = null; const seen = [];
  const fake = async (url, o = {}) => {
    seen.push(o.body || '');
    if (o.method === 'PUT') { stored = JSON.parse(o.body).content; return { ok: true, status: 200, json: async () => ({ content: { sha: 's1' } }) }; }
    return stored ? { ok: true, status: 200, json: async () => ({ sha: 's1', encoding: 'base64', content: stored }) } : { ok: false, status: 404 };
  };
  const mk = (d) => createSync({ config: { dataDir: d, sync: { token: 't', repo: 'o/r', path: 'b.bin', key: 'k', intervalMs: 1e6 } }, log: { info() {}, error() {} }, fetchImpl: fake });
  assert.equal(await mk(dir).restore(), 0);
  assert.equal(await mk(dir).save(), true);
  assert.ok(!seen.join('').includes('data'), 'plaintext must not be uploaded');
  assert.equal(await mk(dir2).restore(), 1);
  assert.equal(fs.readFileSync(path.join(dir2, 'f.txt'), 'utf8'), 'data');
});
