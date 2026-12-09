// Tiny local page that shows each account's QR (or pairing code). Bind to localhost and use an SSH tunnel.
import http from 'node:http';
import crypto from 'node:crypto';
import QRCode from 'qrcode';

export function startQrPage({ config, manager, log = console, chat = null }) {
  const transcript = [];
  const loopback = ['127.0.0.1', 'localhost', '::1'].includes(config.qrHost);
  if (!loopback && !config.inDocker) {
    log.error?.('QR page refused to bind to a non-local address. Keep QR_HOST=127.0.0.1 and use an SSH tunnel.');
    return null;
  }
  if (!loopback && !config.qrToken) { log.error?.('QR page refused to start publicly without QR_TOKEN.'); return null; }
  const server = http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://x');
    if (u.pathname === '/health') { res.writeHead(200, { 'content-type': 'text/plain' }).end('ok'); return; }
    if (u.pathname !== '/' && u.pathname !== '/pair' && u.pathname !== '/chat') { res.writeHead(404).end('not found'); return; }
    const tok = u.searchParams.get('t') || '';
    if (config.qrToken) {
      const a = Buffer.from(tok), b = Buffer.from(config.qrToken);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) { res.writeHead(404).end('not found'); return; }
    }
    const back = '/?t=' + encodeURIComponent(tok);
    let flash = u.searchParams.get('m') || '';
    if (u.pathname === '/chat') {
      if (!chat) { res.writeHead(404).end('not found'); return; }
      if (req.method === 'POST') {
        let raw = ''; for await (const c of req) { raw += c; if (raw.length > 8000) break; }
        const text = (new URLSearchParams(raw).get('text') || '').trim().slice(0, 2000);
        if (text) {
          transcript.push({ who: 'you', text });
          try { for (const r of await chat(text)) transcript.push({ who: 'bot', text: r }); } catch (e) { transcript.push({ who: 'bot', text: 'Error: ' + e.message }); }
          while (transcript.length > 60) transcript.shift();
        }
        res.writeHead(303, { location: '/chat?t=' + encodeURIComponent(tok) + '#end' }).end(); return;
      }
      const eh = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
      const msgs = transcript.map((m) => `<div class="${m.who}">${eh(m.text).replace(/\n/g, '<br>')}</div>`).join('');
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.end(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offer bot chat</title><style>body{font-family:sans-serif;max-width:560px;margin:1em auto;padding:0 1em}.you,.bot{padding:.6em .8em;border-radius:10px;margin:.4em 0;max-width:85%}.you{background:#d9fdd3;margin-left:auto}.bot{background:#eee}textarea{width:100%;box-sizing:border-box;font-size:1.1em;padding:.5em}button{font-size:1.1em;padding:.5em 1.2em;margin-top:.4em}</style><h2>Offer bot chat</h2><p><a href="/?t=${encodeURIComponent(tok)}">Pairing</a></p>${msgs || '<p>Say hi, or: send the offer for a project to a number.</p>'}<form method="post" action="/chat?t=${encodeURIComponent(tok)}"><textarea name="text" rows="3" dir="auto" required autofocus></textarea><br><button>Send</button></form><a id="end"></a>`);
      return;
    }
    if (u.pathname === '/pair') {
      if (req.method !== 'POST') { res.writeHead(303, { location: back }).end(); return; }
      let raw = ''; for await (const c of req) { raw += c; if (raw.length > 2000) break; }
      const f = new URLSearchParams(raw);
      let msg = '';
      try { await manager.accounts.get(f.get('label'))?.requestCode(f.get('number')); } catch (e) { msg = e.message; }
      res.writeHead(303, { location: back + (msg ? '&m=' + encodeURIComponent(msg) : '') }).end(); return;
    }
    const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    let body = '';
    for (const a of manager.accounts.values()) {
      body += `<section><h2>${a.label}${a.number ? ' (+' + a.number + ')' : ''}</h2><p>Status: <b>${a.status}</b></p>`;
      if (a.qr) body += `<div class="qr">${await QRCode.toString(a.qr, { type: 'svg', margin: 1, width: 280 })}</div><p>WhatsApp &gt; Settings &gt; Linked devices &gt; Link a device &gt; scan. The code refreshes by itself.</p>`;
      const code = a.activeCode ? a.activeCode() : a.pairingCode;
      if (code) body += `<p>Code (valid about 2 minutes): <b class="code">${esc(code.length === 8 ? code.slice(0, 4) + '-' + code.slice(4) : code)}</b></p><p>On the phone: WhatsApp &gt; Settings &gt; Linked devices &gt; Link a device &gt; <b>Link with phone number instead</b>, then type this code.</p>`;
      if (a.status === 'waiting-for-scan' && a.requestCode) body += `<form method="post" action="/pair?t=${encodeURIComponent(tok)}"><input type="hidden" name="label" value="${esc(a.label)}"><label>Phone number of the WhatsApp to link (country code, digits only):<br><input name="number" inputmode="numeric" placeholder="201001234567" required></label> <button>Get pairing code</button></form>`;
      if (a.status === 'logged-out') body += '<p>Session was removed from the phone. Delete this account\'s folder in data/auth and restart.</p>';
      body += '</section>';
    }
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    res.end(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offer bot pairing</title><style>body{font-family:sans-serif;max-width:520px;margin:2em auto;padding:0 1em}section{border:1px solid #ccc;border-radius:8px;padding:1em;margin:1em 0}.qr{background:#fff;display:inline-block}.code{font-size:2em;letter-spacing:.1em}.err{color:#b00}input{font-size:1.1em;padding:.4em;width:100%;box-sizing:border-box}button{font-size:1.1em;padding:.5em 1em;margin-top:.5em}</style><h1>Offer bot pairing</h1><p><a href="/chat?t=${encodeURIComponent(tok)}">Open web chat</a> | <a href="${back}">Refresh</a></p>${flash ? `<p class="err">${esc(flash)}</p>` : ''}${body}`);
  });
  server.listen(config.qrPort, config.qrHost, () => log.info?.(`QR page on http://${config.qrHost}:${config.qrPort} (reach it through an SSH tunnel)`));
  return server;
}
