// Baileys layer: one socket per account, each with its own stored session (data/auth/<label>).
import fs from 'node:fs';
import path from 'node:path';
import pino from 'pino';
import qrcodeTerminal from 'qrcode-terminal';
import makeWASocket, { useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion, Browsers } from '@whiskeysockets/baileys';

const userPart = (jid) => (jid ? String(jid).split('@')[0].split(':')[0] : '');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function createManager({ config, log = console }) {
  const accounts = new Map();

  class Account {
    constructor(label) {
      this.label = label;
      this.status = 'connecting';
      this.number = '';
      this.qr = '';
      this.pairingCode = '';
      this.codeAt = 0;
      this.codeTries = [];
      this.sock = null;
      this.jidCache = new Map();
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
            try { this.pairingCode = await sock.requestPairingCode(pn); this.codeAt = Date.now(); log.info?.(`[${this.label}] pairing code: ${this.pairingCode} (WhatsApp > Linked devices > Link with phone number)`); } catch (e) { log.error?.('pairing code failed', e.message); }
          }
        }
        if (connection === 'open') {
          this.status = 'connected'; this.qr = ''; this.pairingCode = ''; this.codeAt = 0;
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
    }
    activeCode() { return this.pairingCode && Date.now() - this.codeAt < 120000 ? this.pairingCode : ''; }
    async requestCode(number) {
      const n = String(number || '').replace(/\D/g, '');
      if (n.length < 8 || n.length > 15) throw new Error('اكتب رقم الموبايل بالكود الدولي، مثلاً 201001234567');
      if (this.status !== 'waiting-for-scan' || !this.sock) throw new Error('الرقم ده مش جاهز للربط دلوقتي. استنى ثواني وجرب تاني.');
      const t0 = Date.now();
      this.codeTries = this.codeTries.filter((x) => t0 - x < 600000);
      if (this.codeTries.length >= 3) throw new Error('طلبت أكواد كتير. استنى 10 دقايق وجرب تاني.');
      this.codeTries.push(t0);
      try { this.pairingCode = await this.sock.requestPairingCode(n); this.codeAt = Date.now(); }
      catch (e) { log.error?.('pairing code failed', e.message); throw new Error('واتساب مرضيش يطلع كود. جرب تاني بعد شوية.'); }
    }
    selfJid() { return this.sock?.user?.id ? userPart(this.sock.user.id) + '@s.whatsapp.net' : null; }
    async reset() { try { this.sock?.end?.(undefined); } catch {} fs.rmSync(this.dir, { recursive: true, force: true }); this.status = 'connecting'; this.number = ''; this.qr = ''; this.pairingCode = ''; this.sock = null; await this.start(); }
    async exists(number) {
      if (this.status !== 'connected') throw new Error('الرقم مش متصل');
      const r = await this.sock.onWhatsApp(number);
      const hit = r?.[0];
      if (!hit?.exists) return false;
      this.jidCache.set(number, hit.jid);
      return true;
    }
    async sendOffer(number, text, images) {
      const jid = this.jidCache.get(number);
      if (!jid) throw new Error('الرقم ده مش على واتساب');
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
    transport: {
      exists: (label, number) => accounts.get(label).exists(number),
      sendOffer: (label, number, text, images) => accounts.get(label).sendOffer(number, text, images),
    },
    async stopAll() { for (const a of accounts.values()) { try { a.sock?.end?.(undefined); } catch {} } },
  };
}
