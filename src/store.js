// File-based persistence: projects (+images), settings, send log (per account). Atomic writes.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fold, tokens } from './text.js';

const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };

export function createStore(config) {
  const dir = config.dataDir;
  const logsDir = path.join(dir, 'logs');
  const mediaDir = path.join(dir, 'media');
  for (const d of [dir, logsDir, mediaDir]) fs.mkdirSync(d, { recursive: true });
  const file = (n) => path.join(dir, n);
  const readJson = (n, d) => { try { return JSON.parse(fs.readFileSync(file(n), 'utf8')); } catch { return d; } };
  const writeJson = (n, v) => { const t = file(n) + '.tmp'; fs.writeFileSync(t, JSON.stringify(v, null, 2)); fs.renameSync(t, file(n)); };

  let projects = readJson('projects.json', []);
  let settings = readJson('settings.json', { dryRun: config.dryRunDefault, accountRule: { mode: 'fixed', label: config.accounts[0] }, rotateIndex: -1 });
  const DEFAULT_NAMES = ['My Business', 'B&B', 'Line 3'];
  if (!settings.accountNames) settings.accountNames = Object.fromEntries(config.accounts.map((l, i) => [l, DEFAULT_NAMES[i] || l]));
  if (!settings.caps) settings.caps = {};
  let samples = readJson('samples.json', []);
  const logFile = file('logs/sent.jsonl');
  let log = [];
  try { log = fs.readFileSync(logFile, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)); } catch {}

  const saveProjects = () => writeJson('projects.json', projects);
  const saveSettings = () => writeJson('settings.json', settings);
  const key = (name) => tokens(name).join(' ');
  const dayKey = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: config.timezone }).format(d);
  const stamp = (d) => new Intl.DateTimeFormat('sv-SE', { timeZone: config.timezone, dateStyle: 'short', timeStyle: 'medium' }).format(d);

  return {
    get settings() { return settings; },
    setSettings(patch) { settings = { ...settings, ...patch }; saveSettings(); },
    voice() { try { return fs.readFileSync(file('voice.txt'), 'utf8').trim(); } catch { return ''; } },
    template() { try { return fs.readFileSync(file('template.txt'), 'utf8'); } catch { return null; } },
    samples: () => samples,
    addSample(text) { samples = [...samples.filter((s) => s !== text), text].slice(-5); writeJson('samples.json', samples); },

    projects: () => projects,
    getProject: (id) => projects.find((p) => p.id === id) || null,
    findExact: (name) => projects.find((p) => key(p.name) === key(name)) || null,
    upsertProject(name, patch = {}) {
      let p = projects.find((x) => key(x.name) === key(name));
      if (!p) {
        p = { id: crypto.randomBytes(4).toString('hex'), name: name.trim(), details: '', price: '', location: '', deadline: '', phrasing: '', images: [], createdAt: new Date().toISOString() };
        projects.push(p);
      }
      for (const k of ['details', 'price', 'location', 'deadline', 'phrasing']) if (patch[k] !== undefined) p[k] = patch[k];
      p.updatedAt = new Date().toISOString();
      saveProjects();
      return p;
    },
    renameProject(id, name) { const p = projects.find((x) => x.id === id); if (p) { p.name = name.trim(); p.updatedAt = new Date().toISOString(); saveProjects(); } return p; },
    removeImage(id, fname) {
      const p = projects.find((x) => x.id === id);
      if (!p || !p.images.includes(fname)) return false;
      fs.rmSync(path.join(mediaDir, id, fname), { force: true });
      p.images = p.images.filter((f) => f !== fname); saveProjects(); return true;
    },
    entries: (n = 100) => log.slice(-n).reverse(),
    mediaFile: (id, f) => path.join(mediaDir, id, f),
    deleteProject(id) {
      projects = projects.filter((p) => p.id !== id);
      saveProjects();
      fs.rmSync(path.join(mediaDir, id), { recursive: true, force: true });
    },
    addImage(id, buffer, mime = 'image/jpeg') {
      const p = projects.find((x) => x.id === id);
      const d = path.join(mediaDir, id);
      fs.mkdirSync(d, { recursive: true });
      const fname = `${Date.now()}-${p.images.length + 1}.${EXT[mime] || 'jpg'}`;
      fs.writeFileSync(path.join(d, fname), buffer);
      p.images.push(fname);
      saveProjects();
      return fname;
    },
    clearImages(id) {
      const p = projects.find((x) => x.id === id);
      fs.rmSync(path.join(mediaDir, id), { recursive: true, force: true });
      p.images = [];
      saveProjects();
    },
    imagePaths: (p) => p.images.map((f) => path.join(mediaDir, p.id, f)).filter((f) => fs.existsSync(f)),

    appendLog(entry) {
      const e = { ts: new Date().toISOString(), ...entry };
      log.push(e);
      fs.appendFileSync(logFile, JSON.stringify(e) + '\n');
      const human = formatEntry(e, stamp(new Date(e.ts)));
      fs.appendFileSync(path.join(logsDir, `${e.account || 'unknown'}.log`), human + '\n\n');
      fs.appendFileSync(path.join(logsDir, 'all.log'), human + '\n\n');
      return e;
    },
    recentLog(n = 10, account = null) {
      return log.filter((e) => !account || e.account === account).slice(-n).map((e) => formatEntry(e, stamp(new Date(e.ts))));
    },
    liveSentToday(account, now = new Date()) {
      const k = dayKey(now);
      return log.filter((e) => e.account === account && e.status === 'sent' && dayKey(new Date(e.ts)) === k).length;
    },
    lastLiveSentAt(account) {
      const l = log.filter((e) => e.account === account && e.status === 'sent').pop();
      return l ? new Date(l.ts) : null;
    },
    stamp,
  };
}

export function formatEntry(e, when) {
  const head = `${when} | ${e.status.toUpperCase()}${e.mode === 'dry-run' ? ' (dry-run)' : ''} | from: ${e.account}${e.accountNumber ? ' (+' + e.accountNumber + ')' : ''} | to: +${e.to}${e.name ? ' (' + e.name + ')' : ''} | project: ${e.project || '-'} | images: ${e.images || 0}`;
  return head + (e.error ? `\nerror: ${e.error}` : '') + `\n${e.text || ''}`;
}
