import fs from 'node:fs';
import { loadConfig, loadEnvFile } from './config.js';
import { createStore } from './store.js';
import { createSender } from './sender.js';
import { createWriter } from './writer.js';
import { createLLM } from './llm.js';
import { createEngine } from './engine.js';
import { createManager } from './whatsapp.js';
import { startQrPage } from './qrpage.js';
import { createSync } from './sync.js';

loadEnvFile();
const config = loadConfig();
const log = { info: (...a) => console.log(new Date().toISOString(), ...a), error: (...a) => console.error(new Date().toISOString(), ...a) };
const sync = createSync({ config, log });
if (sync) { try { await sync.restore(); } catch (e) { log.error('restore failed:', e.message); if (process.env.SYNC_REQUIRED !== '0') process.exit(1); } }
const store = createStore(config);
const llm = createLLM(config.llm);
log.info(`accounts: ${config.accounts.join(', ')} | dry-run: ${store.settings.dryRun} | AI: ${llm ? config.llm.provider + ' / ' + config.llm.model : 'off (rules + template)'}`);
if (!config.adminNumbers.length) log.info('ADMIN_NUMBERS empty: commands are accepted only from each paired number\'s own "message yourself" chat.');

let manager;
const notify = (text) => manager.notify(text).catch((e) => log.error('notify failed', e.message));
const sender = createSender({ store, config, transport: { exists: (l, n) => manager.transport.exists(l, n), sendOffer: (...a) => manager.transport.sendOffer(...a) }, notify });
const writer = createWriter({ llm, store, onError: (e) => log.error('AI error, falling back:', e.message) });
const engine = createEngine({ store, sender, accounts: { list: () => manager.list() }, config, writer, llm, onError: (e) => log.error('AI error, falling back:', e.message) });

manager = createManager({
  config, log,
  onText: async (ctx, text) => { for (const r of await engine.handle(text)) await manager.say(ctx, r); },
  onImages: async (ctx, files, caption) => { for (const r of await engine.handleImages(files, caption)) await manager.say(ctx, r); },
});
let webSerial = Promise.resolve();
const webChat = (text) => { const run = webSerial.then(() => engine.handle(text)); webSerial = run.catch(() => {}); return run; };
startQrPage({ config, manager, log, chat: webChat });
await manager.startAll();
if (sync) sync.start((text) => manager.notify(text));
const stop = async () => { log.info('shutting down'); await manager.stopAll(); if (sync) await sync.save(true).catch((e) => log.error(e.message)); process.exit(0); };
process.on('SIGTERM', stop); process.on('SIGINT', stop);
process.on('unhandledRejection', (e) => log.error('unhandledRejection', e));
