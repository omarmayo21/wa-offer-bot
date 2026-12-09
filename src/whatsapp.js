// Baileys layer: one socket per account, each with its own stored session (data/auth/<label>).
import fs from 'node:fs';
import path from 'node:path';
import pino from 'pino';
import qrcodeTerminal from 'qrcode-terminal';
import makeWASocket, { useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion, Browsers, downloadMediaMessage } from '@whiskeysockets/baileys';
import { isAdminMessage } from './admin.js';

const userPart = (jid) => (jid ? String(jid).split('@')[0].split(':')[0] : '');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const BOT = '🤖 ';

export function createManager({ config, log = console, onText, onImages }) {
  const accounts = new Map();
  let serial = Promise.resolve();
  const enqueue = (fn) => { serial = serial.then(fn).catch((e) => log.error?.('handler error', e)); return serial; };
  let lastCtx = null;

  class Account {
    constructor(label) {
      this.label = label;
      this.status = 'connecting';
      this.number = '';
      this.qr = '';
      this.pairingCode = '';
      this.sock = null;
      this.sentIds = new Set();
      this.seen = new Set();
      this.jidCache = new Map();
      this.imgBatch = new Map();
      this.dir = path.join(config.dataDir, 'auth', label);
    }
    async start() {
      fs.mkdirSync(this.dir, { recursive: true });
      const { state, saveCreds } = await useMultiFileAuthState(this.dir);
      const { version } = await fetchLatestBaileysVersion().catch(() => ({}));
      const logger = pino({ level: config.logLevel });
      const sock = makeWASocket({ auth: state, version, logger, browser: Browsers.ubuntu('Offer Bot'), printQRInTerminal: false, syncFullHistory: false, markOnlineOnConnect: false, generateHighQualityLinkPreview: false });
      this.sock = sock;
      sock.ev.on('creds.update', saveCreds);
      sock.ev.on('connection.update', async (u) => {
        const { connection, lastDisconnect, qr } = u;
        if (qr) {
          this.qr = qr; this.status = 'waiting-for-scan';
          log.info?.(`[${this.label}] scan this QR (WhatsApp > Linked devices > Link a device), or open the local QR page`);
          qrcodeTerminal.generate(qr, { small: true });
          const pn = config.pairing[this.label];
          if (pn && !state.creds.registered && !this.pairingCode) {
            try { this.pairingCode = await sock.requestPairingCode(pn); log.info?.(`[${this.label}] pairing code: ${this.pairingCode} (WhatsApp > Linked devices > Link with phone number)`); } catch (e) { log.error?.('pairing code failed', e.message); }
          }
        }
        if (connection === 'open') {
          this.status = 'connected'; this.qr = ''; this.pairingCode = '';
          this.number = userPart(sock.user?.id);
          log.info?.(`[${this.label}] connected as +${this.number}`);
        }
        if (connection === 'close') {
          const code = lastDisconnect?.error?.output?.statusCode;
          this.qr = '';
          if (code === DisconnectReason.loggedOut) {
            this.status = 'logged-out';
            log.error?.(`[${this.label}] logged out from the phone. Delete ${this.dir} and restart to pair again.`);
          } else {
            this.status = 'reconnecting';
            setTimeout(() => this.start().catch((e) => log.error?.('restart failed', e)), code === DisconnectReason.restartRequired ? 500 : 5000);
          }
        }
      });
      sock.ev.on('messages.upsert', ({ messages, type }) => {
        if (type !== 'notify') return;
        for (const m of messages) this.onMessage(m);
      });
    }
    // On-demand pairing code (link with phone number). Rate limited; the code is shown for 2 minutes only.
    async requestCode(number) {
      const n = String(number || '').replace(/\D/g, '');
      if (!/^\d{8,15}$/.test(n)) throw new Error('Type the full phone number with country code, digits only (example 201001234567).');
      if (this.status === 'connected' || this.sock?.authState?.creds?.registered) throw new Error('This account is already linked.');
      const nowMs = Date.now();
      this.codeAsks = (this.codeAsks || []).filter((x) => nowMs - x < 600000);
      if (this.codeAsks.length >= 3) throw new Error('Too many code requests. Wait 10 minutes.');
      if (!this.sock || this.status !== 'waiting-for-scan') throw new Error('Not ready yet, try again in a few seconds.');
      this.codeAsks.push(nowMs);
      this.pairingCode = await this.sock.requestPairingCode(n);
      this.pairingCodeAt = nowMs;
      return this.pairingCode;
    }
    activeCode() { return this.pairingCode && Date.now() - (this.pairingCodeAt || 0) < 120000 ? this.pairingCode : ''; }
    ownJids() { return { id: this.sock?.user?.id, lid: this.sock?.user?.lid }; }
    selfJid() { return this.sock?.user?.id ? userPart(this.sock.user.id) + '@s.whatsapp.net' : null; }
    onMessage(m) {
      try {
        if (!m.message || !m.key?.id || this.seen.has(m.key.id) || this.sentIds.has(m.key.id)) return;
        this.seen.add(m.key.id); if (this.seen.size > 500) this.seen.delete(this.seen.values().next().value);
        const ts = Number(m.messageTimestamp?.low ?? m.messageTimestamp ?? 0);
        if (ts && Date.now() / 1000 - ts > 120) return; // ignore old backlog after reconnects
        if (!isAdminMessage(m, this.ownJids(), config.adminNumbers)) return;
        const msg = m.message;
        const text = msg.conversation || msg.extendedTextMessage?.text || '';
        const ctx = { label: this.label, jid: m.key.remoteJid };
        if (msg.imageMessage) {
          const cap = msg.imageMessage.caption || '';
          const key = ctx.jid;
          let b = this.imgBatch.get(key);
          if (!b) { b = { msgs: [], caption: '', timer: null }; this.imgBatch.set(key, b); }
          b.msgs.push(m); if (cap && !b.caption) b.caption = cap;
          clearTimeout(b.timer);
          b.timer = setTimeout(() => this.flushImages(key, ctx), 4000);
          return;
        }
        if (!text || text.startsWith(BOT.trim())) return;
        lastCtx = ctx;
        enqueue(() => onText(ctx, text));
      } catch (e) { log.error?.('onMessage', e); }
    }
    async flushImages(key, ctx) {
      const b = this.imgBatch.get(key); this.imgBatch.delete(key);
      if (!b) return;
      const files = [];
      for (const m of b.msgs) {
        try {
          const buffer = await downloadMediaMessage(m, 'buffer', {}, { logger: pino({ level: 'silent' }), reuploadRequest: this.sock.updateMediaMessage });
          files.push({ buffer, mime: m.message.imageMessage.mimetype || 'image/jpeg' });
        } catch (e) { log.error?.('image download failed', e.message); }
      }
      lastCtx = ctx;
      if (files.length) enqueue(() => onImages(ctx, files, b.caption));
      else this.say(ctx.jid, 'ما قدرتش أحمّل الصور. ابعتها تاني. / Could not download the images, please resend.');
    }
    async say(jid, text) {
      const r = await this.sock.sendMessage(jid, { text: BOT + text });
      if (r?.key?.id) this.sentIds.add(r.key.id);
    }
    async exists(number) {
      if (this.status !== 'connected') throw new Error(`${this.label} is not connected`);
      const r = await this.sock.onWhatsApp(number);
      const hit = r?.[0];
      if (!hit?.exists) return false;
      this.jidCache.set(number, hit.jid);
      return true;
    }
    async sendOffer(number, text, images) {
      const jid = this.jidCache.get(number);
      if (!jid) throw new Error('number was not verified on WhatsApp first');
      await this.sock.sendPresenceUpdate('composing', jid);
      await sleep(Math.min(6000, 1200 + text.length * 25 + Math.random() * 1500));
      await this.sock.sendPresenceUpdate('paused', jid);
      if (images.length) {
        const fitsCaption = text.length <= 1000;
        for (let i = 0; i < images.length; i++) {
          const content = { image: fs.readFileSync(images[i]) };
          if (i === 0 && fitsCaption) content.caption = text;
          await this.sock.sendMessage(jid, content);
          if (i < images.length - 1) await sleep(1500 + Math.random() * 2000);
        }
        if (!fitsCaption) { await sleep(1000); await this.sock.sendMessage(jid, { text }); }
      } else {
        await this.sock.sendMessage(jid, { text });
      }
    }
  }

  for (const label of config.accounts) accounts.set(label, new Account(label));

  return {
    accounts,
    async startAll() { for (const a of accounts.values()) await a.start(); },
    list: () => [...accounts.values()].map((a) => ({ label: a.label, status: a.status, number: a.number })),
    async say(ctx, text) { await accounts.get(ctx.label)?.say(ctx.jid, text); },
    // Notifications (send results) go to wherever the owner last talked from, else the first connected self-chat.
    async notify(text) {
      const c = lastCtx && accounts.get(lastCtx.label)?.status === 'connected' ? lastCtx : null;
      if (c) { await accounts.get(c.label).say(c.jid, text); return true; }
      for (const a of accounts.values()) if (a.status === 'connected' && a.selfJid()) { await a.say(a.selfJid(), text); return true; }
      return false; // nobody connected: caller may retry later
    },
    transport: {
      exists: (label, number) => accounts.get(label).exists(number),
      sendOffer: (label, number, text, images) => accounts.get(label).sendOffer(number, text, images),
    },
    async stopAll() { for (const a of accounts.values()) { try { a.sock?.end?.(undefined); } catch {} } },
  };
}
