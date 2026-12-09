import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadConfig } from '../src/config.js';
import { createStore } from '../src/store.js';
import { createSender } from '../src/sender.js';
import { createWriter } from '../src/writer.js';
import { createEngine } from '../src/engine.js';

export function rig({ env = {}, llm = null, accountsInfo } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wabot-'));
  const config = loadConfig({ DATA_DIR: dir, ACCOUNTS: 'main,second', DAILY_CAP: '10', UI_LANG: 'auto', ...env });
  const store = createStore(config);
  const sent = []; const notes = [];
  const infos = accountsInfo || [{ label: 'main', status: 'connected', number: '201000000001' }, { label: 'second', status: 'connected', number: '201000000002' }];
  const accounts = { list: () => infos };
  const transport = { exists: async () => true, sendOffer: async (label, number, text, images) => { sent.push({ label, number, text, images }); } };
  const sender = createSender({ store, config, transport, notify: (m) => notes.push(m), sleep: async () => {}, rand: () => 0.5 });
  const writer = createWriter({ llm, store });
  const engine = createEngine({ store, sender, accounts, config, writer, llm });
  const idle = async () => { for (let i = 0; i < 50; i++) await new Promise((r) => setImmediate(r)); };
  return { dir, config, store, sender, engine, sent, notes, infos, idle, say: async (t) => (await engine.handle(t)).join('\n') };
}
