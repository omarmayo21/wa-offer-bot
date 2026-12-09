// Deterministic sender. One queue per account (own cap, own delays, own log).
// A job carries the exact number, text and images the owner confirmed. Nothing else is ever sent.
export function createSender({ store, config, transport, notify = () => {}, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), rand = Math.random, now = () => new Date() }) {
  const queues = new Map();
  const lastAt = new Map();
  const q = (label) => { if (!queues.has(label)) queues.set(label, { jobs: [], running: false }); return queues.get(label); };
  const between = (a, b) => a + rand() * (b - a);

  const api = {
    cap: (label) => store.settings.caps?.[label] ?? config.capFor(label),
    usedToday: (label) => store.liveSentToday(label, now()),
    pending: (label) => q(label).jobs.filter((j) => !j.cancelled).length,
    remaining: (label) => api.cap(label) - api.usedToday(label) - api.pending(label),
    pendingTotal: () => [...queues.values()].reduce((n, x) => n + x.jobs.filter((j) => !j.cancelled).length, 0),

    enqueue(jobs) {
      for (const j of jobs) { q(j.account).jobs.push({ ...j, cancelled: false }); }
      for (const label of new Set(jobs.map((j) => j.account))) api._run(label);
      return jobs.length;
    },

    cancelAll() {
      let n = 0;
      for (const [label, x] of queues) {
        for (const j of x.jobs) if (!j.cancelled && !j.started) {
          j.cancelled = true; n++;
          store.appendLog({ account: label, accountNumber: j.accountNumber, to: j.number, name: j.name, project: j.project, text: j.text, images: j.images.length, mode: j.dry ? 'dry-run' : 'live', status: 'cancelled' });
        }
      }
      return n;
    },

    async _run(label) {
      const x = q(label);
      if (x.running) return;
      x.running = true;
      try {
        while (x.jobs.length) {
          const job = x.jobs[0];
          const sinceLast = lastAt.has(label) ? now() - lastAt.get(label) : Infinity;
          let ms;
          if (job.dry) ms = between(...config.dryDelayMs);
          else if (sinceLast < config.delayMax * 1000 * 2) ms = between(config.delayMin * 1000, config.delayMax * 1000);
          else ms = between(config.firstDelayMin * 1000, config.firstDelayMax * 1000);
          await sleep(ms);
          if (job.cancelled) { x.jobs.shift(); continue; }
          job.started = true;
          try { await api._execute(label, job); } catch (e) { /* logged inside */ }
          lastAt.set(label, now());
          x.jobs.shift();
        }
      } finally { x.running = false; }
    },

    async _execute(label, job) {
      const base = { account: label, accountNumber: job.accountNumber, to: job.number, name: job.name, project: job.project, text: job.text, images: job.images.length, mode: job.dry ? 'dry-run' : 'live' };
      if (job.dry) {
        store.appendLog({ ...base, status: 'dry-run' });
        notify(job.lang === 'en'
          ? `🧪 [dry run] would send from ${label} to +${job.number}${job.name ? ' (' + job.name + ')' : ''}:\n${job.text}${job.images.length ? `\n📷 ${job.images.length} image(s)` : ''}`
          : `🧪 [تجربة] كان هيتبعت من ${label} إلى +${job.number}${job.name ? ' (' + job.name + ')' : ''}:\n${job.text}${job.images.length ? `\n📷 ${job.images.length} صور` : ''}`);
        return;
      }
      if (api.usedToday(label) >= api.cap(label)) {
        store.appendLog({ ...base, status: 'skipped', error: 'daily cap reached' });
        notify(`⛔ ${label}: daily cap (${api.cap(label)}) reached, did not send to +${job.number}.`);
        return;
      }
      try {
        const exists = await transport.exists(label, job.number);
        if (!exists) throw new Error('number is not on WhatsApp');
        await transport.sendOffer(label, job.number, job.text, job.images);
        store.appendLog({ ...base, status: 'sent' });
        notify(job.lang === 'en'
          ? `✅ sent from ${label} to +${job.number}${job.name ? ' (' + job.name + ')' : ''} (${api.usedToday(label)}/${api.cap(label)} today)`
          : `✅ اتبعت من ${label} إلى +${job.number}${job.name ? ' (' + job.name + ')' : ''} (${api.usedToday(label)}/${api.cap(label)} النهارده)`);
      } catch (e) {
        store.appendLog({ ...base, status: 'failed', error: String(e.message || e) });
        notify(`⚠️ ${label}: failed to send to +${job.number}: ${e.message || e}`);
      }
    },
  };
  return api;
}
