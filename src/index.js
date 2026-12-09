import { loadConfig, loadEnvFile } from './config.js';
import { createStore } from './store.js';
import { createSender } from './sender.js';
import { createWriter } from './writer.js';
import { createLLM } from './llm.js';
import { createBrain } from './brain.js';
import { createEngine } from './engine.js';
import { createManager } from './whatsapp.js';
import { startDashboard } from './dashboard.js';
import { createSync } from './sync.js';

loadEnvFile();
const config = loadConfig();
const log = { info: (...a) => console.log(new Date().toISOString(), ...a), error: (...a) => console.error(new Date().toISOString(), ...a) };
const sync = createSync({ config, log });
if (sync) { try { await sync.restore(); } catch (e) { log.error('restore failed:', e.message); if (process.env.SYNC_REQUIRED !== '0') process.exit(1); } }
const store = createStore(config);
const llm = createLLM(config.llm);
log.info(`accounts: ${config.accounts.join(', ')} | dry-run: ${store.settings.dryRun} | AI: ${llm ? config.llm.provider + ' / ' + config.llm.model : 'off (rules + template)'}`);

// Alerts shown at the top of the dashboard (failed sends, cap reached, backup problems). Nothing goes through WhatsApp chats.
const notices = [];
const notice = (text) => { notices.push({ ts: Date.now(), text }); while (notices.length > 50) notices.shift(); log.error('notice:', text); return true; };

let manager;
const sender = createSender({
  store, config,
  transport: { exists: (l, n) => manager.transport.exists(l, n), sendOffer: (...a) => manager.transport.sendOffer(...a) },
  notify: (text) => { if (/^[⚠⛔]/u.test(text)) notice(text); },
});
const writer = createWriter({ llm, store, onError: (e) => log.error('AI error, falling back:', e.message) });
manager = createManager({ config, log });
const names = () => store.settings.accountNames || {};
const accounts = { list: () => manager.list().map((a) => ({ ...a, name: names()[a.label] || a.label })) };
const engine = createEngine({ store, sender, accounts, config, writer, llm, onError: (e) => log.error('AI error, falling back:', e.message) });

const brain = llm ? createBrain({ llm, store, engine, accounts: () => accounts.list(), onError: (e) => log.error('AI error:', e.message) }) : null;
let serial = Promise.resolve();
const chat = (text, mode) => {
  const run = serial.then(() => (mode === 'confirm' ? engine.confirm() : mode === 'cancel' ? engine.cancel() : (async () => (brain && (await brain.handle(text))) || engine.handle(text))()));
  serial = run.catch(() => {});
  return run;
};
startDashboard({ config, manager, store, sender, engine, notices, log, chat, brain });
await manager.startAll();
if (sync) sync.start(async (text) => notice(text));
const stop = async () => { log.info('shutting down'); await manager.stopAll(); if (sync) await sync.save(true).catch((e) => log.error(e.message)); process.exit(0); };
process.on('SIGTERM', stop); process.on('SIGINT', stop);
process.on('unhandledRejection', (e) => log.error('unhandledRejection', e));
