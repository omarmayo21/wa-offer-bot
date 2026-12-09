// Tiny local page that shows each account's QR (or pairing code). Bind to localhost and use an SSH tunnel.
import http from 'node:http';
import crypto from 'node:crypto';
import QRCode from 'qrcode';

export function startQrPage({ config, manager, log = console }) {
  const loopback = ['127.0.0.1', 'localhost', '::1'].includes(config.qrHost);
  if (!loopback && !config.inDocker) {
    log.error?.('QR page refused to bind to a non-local address. Keep QR_HOST=127.0.0.1 and use an SSH tunnel.');
    return null;
  }
  if (!loopback && !config.qrToken) { log.error?.('QR page refused to start publicly without QR_TOKEN.'); return null; }
  const server = http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://x');
    if (u.pathname === '/health') { res.writeHead(200, { 'content-type': 'text/plain' }).end('ok'); return; }
    if (u.pathname !== '/') { res.writeHead(404).end('not found'); return; }
    if (config.qrToken) {
      const a = Buffer.from(u.searchParams.get('t') || ''), b = Buffer.from(config.qrToken);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) { res.writeHead(404).end('not found'); return; }
    }
    let body = '';
    for (const a of manager.accounts.values()) {
      body += `<section><h2>${a.label}${a.number ? ' (+' + a.number + ')' : ''}</h2><p>Status: <b>${a.status}</b></p>`;
      if (a.qr) body += `<div class="qr">${await QRCode.toString(a.qr, { type: 'svg', margin: 1, width: 280 })}</div><p>WhatsApp &gt; Settings &gt; Linked devices &gt; Link a device &gt; scan. The code refreshes by itself.</p>`;
      if (a.pairingCode) body += `<p>Or link with phone number, code: <code>${a.pairingCode}</code></p>`;
      if (a.status === 'logged-out') body += '<p>Session was removed from the phone. Delete this account\'s folder in data/auth and restart.</p>';
      body += '</section>';
    }
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    res.end(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="refresh" content="5"><title>Offer bot pairing</title><style>body{font-family:sans-serif;max-width:520px;margin:2em auto;padding:0 1em}section{border:1px solid #ccc;border-radius:8px;padding:1em;margin:1em 0}.qr{background:#fff;display:inline-block}</style><h1>Offer bot pairing</h1>${body}`);
  });
  server.listen(config.qrPort, config.qrHost, () => log.info?.(`QR page on http://${config.qrHost}:${config.qrPort} (reach it through an SSH tunnel)`));
  return server;
}
