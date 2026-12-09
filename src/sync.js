// Encrypted backup of the data dir (WhatsApp sessions, projects, media, logs) to a PRIVATE GitHub repo.
// Needed on hosts with an ephemeral disk (Render free). Everything is AES-256-GCM encrypted before upload.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';

const MAGIC = Buffer.from('WABOT1');

export function pack(dir) {
  const files = {};
  const walk = (d) => {
    for (const e of fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }) : []) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.isFile()) files[path.relative(dir, p).split(path.sep).join('/')] = fs.readFileSync(p).toString('base64');
    }
  };
  walk(dir);
  return zlib.gzipSync(Buffer.from(JSON.stringify(files)));
}

export function unpack(buf, dir) {
  const files = JSON.parse(zlib.gunzipSync(buf).toString());
  for (const [rel, b64] of Object.entries(files)) {
    const target = path.resolve(dir, rel);
    if (!target.startsWith(path.resolve(dir) + path.sep)) continue; // never write outside dir
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, Buffer.from(b64, 'base64'));
  }
  return Object.keys(files).length;
}

const keyOf = (secret) => crypto.createHash('sha256').update(String(secret)).digest();
export function encrypt(buf, secret) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', keyOf(secret), iv);
  const enc = Buffer.concat([c.update(buf), c.final()]);
  return Buffer.concat([MAGIC, iv, c.getAuthTag(), enc]);
}
export function decrypt(buf, secret) {
  if (!buf.subarray(0, MAGIC.length).equals(MAGIC)) throw new Error('bad backup header');
  const iv = buf.subarray(6, 18), tag = buf.subarray(18, 34), enc = buf.subarray(34);
  const d = crypto.createDecipheriv('aes-256-gcm', keyOf(secret), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(enc), d.final()]);
}

export function createSync({ config, log = console, fetchImpl = fetch }) {
  const s = config.sync;
  if (!s) return null;
  const url = `https://api.github.com/repos/${s.repo}/contents/${s.path}`;
  const headers = { authorization: `Bearer ${s.token}`, accept: 'application/vnd.github+json', 'user-agent': 'wa-offer-bot', 'x-github-api-version': '2022-11-28' };
  let sha = null, lastHash = '', busy = false;

  async function restore() {
    const r = await fetchImpl(url, { headers });
    if (r.status === 404) { log.info('sync: no backup yet, starting fresh'); return 0; }
    if (!r.ok) throw new Error('sync restore failed: HTTP ' + r.status);
    const j = await r.json();
    sha = j.sha;
    let content = j.content;
    if (!content || j.encoding !== 'base64') { // large files: fetch raw
      const raw = await fetchImpl(url, { headers: { ...headers, accept: 'application/vnd.github.raw+json' } });
      content = Buffer.from(await raw.arrayBuffer()).toString('base64');
    }
    const n = unpack(decrypt(Buffer.from(content, 'base64'), s.key), config.dataDir);
    log.info(`sync: restored ${n} files`);
    return n;
  }

  async function save(force = false) {
    if (busy) return false;
    busy = true;
    try {
      const packed = pack(config.dataDir);
      const h = crypto.createHash('sha256').update(packed).digest('hex');
      if (!force && h === lastHash) return false;
      const body = JSON.stringify({ message: 'backup', content: encrypt(packed, s.key).toString('base64'), ...(sha ? { sha } : {}) });
      let r = await fetchImpl(url, { method: 'PUT', headers, body });
      if (r.status === 409 || r.status === 422) { // stale sha: refetch and retry once
        const g = await fetchImpl(url, { headers });
        if (g.ok) sha = (await g.json()).sha;
        r = await fetchImpl(url, { method: 'PUT', headers, body: JSON.stringify({ message: 'backup', content: encrypt(packed, s.key).toString('base64'), ...(sha ? { sha } : {}) }) });
      }
      if (!r.ok) throw new Error('sync save failed: HTTP ' + r.status);
      sha = (await r.json()).content.sha;
      lastHash = h;
      return true;
    } finally { busy = false; }
  }

  function start() {
    const t = setInterval(() => save().catch((e) => log.error(e.message)), s.intervalMs);
    t.unref?.();
    return t;
  }
  return { restore, save, start };
}
