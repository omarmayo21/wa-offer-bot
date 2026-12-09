// Web dashboard: the only control surface. Two gates: the secret token in the URL (to reach the login page)
// and a password (session cookie). Everything else returns 404/401.
import http from 'node:http';
import fs from 'node:fs';
import crypto from 'node:crypto';
import QRCode from 'qrcode';
import { loginPage, appPage } from './ui.js';

const sha = (s) => crypto.createHash('sha256').update(String(s)).digest();
const same = (a, b) => crypto.timingSafeEqual(sha(a), sha(b));
const MIME = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif' };
const OK_IMG = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const STATUS_TEXT = { connected: 'Connected', 'waiting-for-scan': 'Needs pairing', connecting: 'Connecting', reconnecting: 'Disconnected, reconnecting', 'logged-out': 'Logged out' };

export function startDashboard({ config, manager, store, sender, engine, accountNames, notices, log = console, chat, now = () => Date.now() }) {
  const loopback = ['127.0.0.1', 'localhost', '::1'].includes(config.qrHost);
  if (!loopback && (!config.qrToken || !config.dashboardPassword)) { log.error?.('Dashboard refused to start publicly without QR_TOKEN and DASHBOARD_PASSWORD.'); return null; }
  const sessions = new Map();
  let fails = []; // timestamps of failed logins
  const transcript = [];
  const say = (who, text) => { transcript.push({ who, text }); while (transcript.length > 80) transcript.shift(); };

  const valid = (req) => {
    const m = /(?:^|;\s*)sid=([a-f0-9]{48})/.exec(req.headers.cookie || '');
    const exp = m && sessions.get(m[1]);
    if (!exp || exp < now()) { if (m) sessions.delete(m[1]); return false; }
    return true;
  };
  const json = (res, code, obj) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); };
  const readBody = async (req, max) => { let raw = ''; for await (const c of req) { raw += c; if (raw.length > max) throw new Error('too large'); } return raw; };
  const nameOf = (label) => store.settings.accountNames?.[label] || label;

  async function state() {
    const accounts = [];
    for (const a of manager.accounts.values()) {
      accounts.push({
        label: a.label, name: nameOf(a.label), number: a.number, status: a.status, statusText: STATUS_TEXT[a.status] || a.status,
        cap: sender.cap(a.label), used: sender.usedToday(a.label), queued: sender.pending(a.label),
        qr: a.status === 'waiting-for-scan' && a.qr ? await QRCode.toString(a.qr, { type: 'svg', margin: 1, width: 220 }) : '',
        code: a.activeCode ? a.activeCode() : '',
      });
    }
    return {
      dryRun: store.settings.dryRun, accounts, notices: notices.slice(-10), pending: sender.pendingTotal(),
      transcript, card: engine.card(),
      projects: store.projects().map((p) => ({ id: p.id, name: p.name, price: p.price, location: p.location, deadline: p.deadline, details: p.details, phrasing: p.phrasing, images: p.images })),
      log: store.entries(100).map((e) => ({ time: store.stamp(new Date(e.ts)), from: nameOf(e.account), to: e.to, name: e.name, project: e.project, text: e.text, status: e.status, mode: e.mode, error: e.error })),
    };
  }

  async function api(req, res, path) {
    if (req.method === 'GET' && path === '/api/state') return json(res, 200, await state());
    if (req.method !== 'POST' || req.headers['x-requested-with'] !== 'dash') return json(res, 400, { error: 'bad request' });
    let b; try { b = JSON.parse((await readBody(req, 8_000_000)) || '{}'); } catch { return json(res, 400, { error: 'bad body' }); }
    const str = (v, max) => String(v ?? '').slice(0, max);
    switch (path) {
      case '/api/logout': { const m = /sid=([a-f0-9]{48})/.exec(req.headers.cookie || ''); if (m) sessions.delete(m[1]); res.setHeader('set-cookie', 'sid=; Max-Age=0; Path=/'); return json(res, 200, {}); }
      case '/api/chat': {
        const text = str(b.text, 20000).trim();
        if (!text) return json(res, 400, { error: 'empty' });
        say('you', text.length > 600 ? text.slice(0, 600) + ' ...' : text);
        try { for (const r of await chat(text)) say('bot', r); } catch (e) { say('bot', 'Error: ' + e.message); }
        return json(res, 200, {});
      }
      case '/api/chat/confirm': { try { for (const r of await chat(null, 'confirm')) say('bot', r); } catch (e) { say('bot', 'Error: ' + e.message); } return json(res, 200, {}); }
      case '/api/chat/cancel': { for (const r of await chat(null, 'cancel')) say('bot', r); return json(res, 200, {}); }
      case '/api/dry': store.setSettings({ dryRun: !!b.on }); say('bot', b.on ? '🧪 Test mode ON.' : '🔴 Test mode OFF: confirmed messages are really sent.'); return json(res, 200, {});
      case '/api/stop': { const n = sender.cancelAll(); say('bot', n ? `Cancelled ${n} queued message(s).` : 'The queue was empty.'); return json(res, 200, {}); }
      case '/api/pair': {
        const a = manager.accounts.get(b.label);
        if (!a) return json(res, 404, { error: 'unknown number' });
        try { await a.requestCode(b.number); } catch (e) { return json(res, 400, { error: e.message }); }
        return json(res, 200, {});
      }
      case '/api/account/reset': { const a = manager.accounts.get(b.label); if (!a || a.status !== 'logged-out') return json(res, 400, { error: 'only a logged-out number can be reset' }); await a.reset(); return json(res, 200, {}); }
      case '/api/account': {
        const a = manager.accounts.get(b.label);
        if (!a) return json(res, 404, { error: 'unknown number' });
        const name = str(b.name, 30).trim();
        if (!name) return json(res, 400, { error: 'name is empty' });
        for (const o of manager.accounts.values()) if (o.label !== a.label && nameOf(o.label).toLowerCase() === name.toLowerCase()) return json(res, 400, { error: 'another number already has that name' });
        const cap = Math.round(Number(b.cap));
        if (!Number.isFinite(cap) || cap < 0 || cap > 500) return json(res, 400, { error: 'cap must be 0 to 500' });
        store.setSettings({ accountNames: { ...store.settings.accountNames, [a.label]: name }, caps: { ...store.settings.caps, [a.label]: cap } });
        return json(res, 200, {});
      }
      case '/api/project': {
        const name = str(b.name, 80).trim();
        if (!name) return json(res, 400, { error: 'offer name is empty' });
        const patch = { price: str(b.price, 200), location: str(b.location, 200), deadline: str(b.deadline, 200), details: str(b.details, 3000), phrasing: str(b.phrasing, 1500) };
        const existing = b.id ? store.getProject(b.id) : null;
        const clash = store.findExact(name);
        if (clash && (!existing || clash.id !== existing.id)) return json(res, 400, { error: 'an offer with that name already exists' });
        if (existing) { if (existing.name !== name) store.renameProject(existing.id, name); store.upsertProject(name, patch); } else store.upsertProject(name, patch);
        return json(res, 200, {});
      }
      case '/api/project/delete': { const p = store.getProject(b.id); if (!p) return json(res, 404, { error: 'not found' }); store.deleteProject(p.id); return json(res, 200, {}); }
      case '/api/project/image': {
        const p = store.getProject(b.id);
        if (!p) return json(res, 404, { error: 'not found' });
        if (!OK_IMG.has(b.mime)) return json(res, 400, { error: 'only jpg, png, webp or gif' });
        if (p.images.length >= 10) return json(res, 400, { error: 'at most 10 images per offer' });
        const buf = Buffer.from(String(b.data || ''), 'base64');
        if (!buf.length || buf.length > 5_000_000) return json(res, 400, { error: 'image must be under 5 MB' });
        store.addImage(p.id, buf, b.mime);
        return json(res, 200, {});
      }
      case '/api/project/image/remove': return json(res, store.removeImage(String(b.id), String(b.file)) ? 200 : 404, {});
      default: return json(res, 404, { error: 'not found' });
    }
  }

  const server = http.createServer(async (req, res) => {
    try {
      const u = new URL(req.url, 'http://x');
      const path = u.pathname;
      if (path === '/health') { res.writeHead(200, { 'content-type': 'text/plain' }).end('ok'); return; }
      const secure = (req.headers['x-forwarded-proto'] || '') === 'https';
      if (path === '/login' && req.method === 'POST') {
        const tok = u.searchParams.get('t') || '';
        if (config.qrToken && !same(tok, config.qrToken)) { res.writeHead(404).end('not found'); return; }
        fails = fails.filter((x) => now() - x < 600000);
        if (fails.length >= 5) { res.writeHead(429, { 'content-type': 'text/html; charset=utf-8' }).end(loginPage(tok, 'Too many wrong passwords. Wait 10 minutes.')); return; }
        const pw = new URLSearchParams(await readBody(req, 2000)).get('password') || '';
        if (!config.dashboardPassword || !same(pw, config.dashboardPassword)) {
          fails.push(now());
          res.writeHead(401, { 'content-type': 'text/html; charset=utf-8' }).end(loginPage(tok, 'Wrong password.')); return;
        }
        fails = [];
        const sid = crypto.randomBytes(24).toString('hex');
        sessions.set(sid, now() + 12 * 3600 * 1000);
        res.writeHead(303, { location: '/', 'set-cookie': `sid=${sid}; HttpOnly; SameSite=Strict; Path=/; Max-Age=43200${secure ? '; Secure' : ''}` }).end();
        return;
      }
      if (path === '/') {
        if (valid(req)) { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }).end(appPage); return; }
        const tok = u.searchParams.get('t') || '';
        if (config.qrToken && !same(tok, config.qrToken)) { res.writeHead(404).end('not found'); return; }
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }).end(loginPage(tok)); return;
      }
      if (path.startsWith('/api/') || path.startsWith('/media/')) {
        if (!valid(req)) { json(res, 401, { error: 'login' }); return; }
        if (path.startsWith('/media/')) {
          const m = /^\/media\/([A-Za-z0-9]+)\/([A-Za-z0-9._-]+)$/.exec(path);
          const f = m && store.mediaFile(m[1], m[2]);
          if (!f || !fs.existsSync(f)) { res.writeHead(404).end('not found'); return; }
          res.writeHead(200, { 'content-type': MIME[m[2].split('.').pop()] || 'application/octet-stream', 'cache-control': 'private, max-age=60' }); res.end(fs.readFileSync(f)); return;
        }
        await api(req, res, path); return;
      }
      res.writeHead(404).end('not found');
    } catch (e) { log.error?.('dashboard error', e.message); if (!res.headersSent) res.writeHead(500).end('error'); }
  });
  server.listen(config.qrPort, config.qrHost, () => log.info?.(`dashboard on ${config.qrHost}:${config.qrPort}`));
  return server;
}
