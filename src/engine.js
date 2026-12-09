// The conversation brain: admin message in, replies out. Holds the one active "session"
// (collect missing details -> show draft -> confirm -> hand exact jobs to the sender).
import { clean, fold, hasArabic, extractPhones, tokens } from './text.js';
import { parseKeyed } from './parse.js';
import { interpret, contentTokens, stopWords } from './interpret.js';

export function createEngine({ store, sender, accounts, config, writer, llm = null, onError = () => {} }) {
  let session = null;
  let lang = 'ar';
  const t = (ar, en) => (lang === 'ar' ? ar : en);
  const FIELD_AR = { price: 'السعر', location: 'الموقع', deadline: 'آخر موعد', project: 'اسم المشروع', recipients: 'رقم العميل' };
  const FIELD_EN = { price: 'price', location: 'location', deadline: 'deadline', project: 'project name', recipients: "client's number" };
  const fieldLabel = (id) => {
    if (id.startsWith('name')) return t(`اسم العميل${session.recipients.length > 1 ? ' ' + id.slice(4) + ' (+' + session.recipients[+id.slice(4) - 1].number + ')' : ''}`, `client name${session.recipients.length > 1 ? ' ' + id.slice(4) : ''}`);
    return t(FIELD_AR[id], FIELD_EN[id]);
  };

  // ---------- project matching ----------
  function matchProject(query) {
    const qt = new Set(contentTokens(query));
    if (!qt.size) return { kind: 'none' };
    const scored = store.projects().map((p) => {
      const pt = new Set(contentTokens(p.name));
      const inter = [...pt].filter((x) => qt.has(x)).length;
      return { p, cover: inter / qt.size, share: pt.size ? inter / pt.size : 0 };
    }).filter((s) => s.cover >= 0.75 && s.share >= 0.5).sort((a, b) => b.cover - a.cover || b.share - a.share);
    if (!scored.length) return { kind: 'none' };
    const [a, b] = scored;
    if (b && Math.abs(a.cover - b.cover) < 0.01 && Math.abs(a.share - b.share) < 0.01) return { kind: 'ambiguous', names: scored.filter((s) => s.cover === a.cover && s.share === a.share).map((s) => s.p.name) };
    return { kind: 'found', project: a.p };
  }
  const titleName = (q) => q.split(/\s+/).filter((w) => !stopWords.has(fold(w))).join(' ').trim();

  // ---------- accounts ----------
  function resolveAccount(ref) {
    if (!ref) return null;
    const list = accounts.list();
    const r = fold(String(ref)).replace(/[^\p{L}\p{N}]/gu, '');
    if (!r) return null;
    const ORD = { الاول: 1, الاولاني: 1, اول: 1, first: 1, التاني: 2, التانيه: 2, تاني: 2, second: 2, التالت: 3, تالت: 3, third: 3 };
    const byLabel = list.find((a) => fold(a.label).replace(/[^\p{L}\p{N}]/gu, '') === r);
    if (byLabel) return byLabel.label;
    const byName = list.find((a) => a.name && fold(a.name).replace(/[^\p{L}\p{N}]/gu, '') === r);
    if (byName) return byName.label;
    if (/^\d$/.test(r) && list[+r - 1]) return list[+r - 1].label;
    if (ORD[r] && list[ORD[r] - 1]) return list[ORD[r] - 1].label;
    if (/^\d{3,}$/.test(r)) { const m = list.filter((a) => a.number && a.number.endsWith(r)); if (m.length === 1) return m[0].label; }
    return null;
  }
  // A number's display name typed anywhere in the sentence ("from B&B ...") picks that number.
  function mentionedAccount(text) {
    const norm = (s) => ' ' + fold(s).replace(/[^\p{L}\p{N}]+/gu, ' ').trim() + ' ';
    const hay = norm(text);
    const hits = accounts.list().filter((a) => a.name && norm(a.name).trim().length >= 2 && hay.includes(norm(a.name)));
    return hits.length === 1 ? hits[0].label : null;
  }
  const resolveRefs = (refs) => { for (const r of refs || []) { const l = resolveAccount(r); if (l) return l; } return null; };

  function pickAccounts(n, explicit) {
    const dry = store.settings.dryRun;
    const list = accounts.list();
    const reserved = {};
    const ok = (a) => (dry || a.status === 'connected') && (dry || sender.remaining(a.label) - (reserved[a.label] || 0) > 0);
    const why = (a) => (!a ? t('الرقم ده مش موجود', 'unknown account') : a.status !== 'connected' ? t(`${a.label} مش متصل دلوقتي`, `${a.label} is not connected`) : t(`${a.label} وصل للحد اليومي`, `${a.label} reached its daily cap`));
    const assign = []; const errors = [];
    const rule = store.settings.accountRule;
    let rot = store.settings.rotateIndex;
    for (let i = 0; i < n; i++) {
      let chosen = null;
      const fixedLabel = explicit || (rule.mode === 'fixed' ? rule.label : null);
      if (fixedLabel) {
        const a = list.find((x) => x.label === fixedLabel);
        if (a && ok(a)) chosen = a; else errors.push(why(a));
      } else if (rule.mode === 'rotate') {
        for (let k = 1; k <= list.length && !chosen; k++) { const a = list[(rot + k) % list.length]; if (ok(a)) { chosen = a; rot = (rot + k) % list.length; } }
        if (!chosen) errors.push(t('مفيش رقم متاح (متصل ومحصلش الحد اليومي)', 'no account available (connected and under cap)'));
      } else {
        const c = list.filter(ok).sort((a, b) => (sender.remaining(b.label) - (reserved[b.label] || 0)) - (sender.remaining(a.label) - (reserved[a.label] || 0)));
        if (c.length) chosen = c[0]; else errors.push(t('مفيش رقم متاح (متصل ومحصلش الحد اليومي)', 'no account available (connected and under cap)'));
      }
      if (chosen) { assign.push(chosen); reserved[chosen.label] = (reserved[chosen.label] || 0) + 1; } else break;
    }
    return { assign, errors: [...new Set(errors)], rot };
  }

  // ---------- formatting ----------
  const fmtProject = (p) => [
    `«${p.name}»`,
    p.details ? `${t('تفاصيل', 'details')}: ${p.details}` : null,
    `${t('السعر', 'price')}: ${p.price || '—'}`,
    `${t('الموقع', 'location')}: ${p.location || '—'}`,
    `${t('آخر موعد', 'deadline')}: ${p.deadline || '—'}`,
    `📷 ${p.images.length} ${t('صور', 'image(s)')}`,
    p.phrasing ? `${t('صياغة مثبتة', 'pinned wording')}: ${p.phrasing.slice(0, 80)}${p.phrasing.length > 80 ? '…' : ''}` : null,
  ].filter(Boolean).join('\n');

  const helpText = () => t(
`أنا مساعدك لإرسال العروض. اتكلم معايا عادي:
• "ابعت عرض كومباوند X لـ 01012345678 اسمه أحمد" (أو اكتب اسم المشروع بس)
• هسألك على الناقص بس، وأعرضلك الرسالة، تقول "تمام" وأبعتها.
• صور: ابعتلي الصور مع اسم المشروع في الكابشن، وتتحفظ معاه.
• "المشاريع" | "تفاصيل X" | "احفظ مشروع X: السعر.. الموقع.. الموعد.." | "امسح مشروع X" | "امسح صور X"
• "ثبت الصياغة X: <نص فيه {name}>" عشان رسالة ثابتة للمشروع
• "من رقم 2" لاختيار الرقم، "الارقام"، "افتراضي <رقم>"، "بالتناوب"
• "سجل" لآخر اللي اتبعت | "حالة" | "اقفل وضع التجربة" / "شغل وضع التجربة" | "وقف" للطابور`,
`I'm your offer-sending assistant. Just talk to me:
• "send the Compound X offer to 01012345678, name Ahmed" (or only the project name)
• I ask only for what's missing, show the message, you say "ok" and I send it.
• Images: send them with the project name as caption; they're stored with it.
• "projects" | "show X" | "save project X: price.. location.. deadline.." | "delete project X" | "delete images X"
• "pin wording X: <text with {name}>" for a fixed message per project
• "from account 2" to pick the number, "accounts", "default <account>", "rotate"
• "log" for recent sends | "status" | "dry run off/on" | "stop" for the queue`);

  function statusText() {
    const s = store.settings;
    const lines = [t(`وضع التجربة: ${s.dryRun ? 'شغال (مفيش حاجة بتتبعت فعلاً)' : 'مقفول (الإرسال فعلي)'}`, `Dry run: ${s.dryRun ? 'ON (nothing is really sent)' : 'OFF (live sending)'}`)];
    for (const a of accounts.list()) lines.push(`• ${a.label}${a.number ? ' (+' + a.number + ')' : ''}: ${a.status} | ${t('النهارده', 'today')} ${sender.usedToday(a.label)}/${sender.cap(a.label)} | ${t('في الطابور', 'queued')} ${sender.pending(a.label)}`);
    const r = s.accountRule;
    lines.push(t(`اختيار الرقم: ${r.mode === 'fixed' ? 'ثابت (' + r.label + ')' : r.mode === 'rotate' ? 'بالتناوب' : 'الأقل استخداماً'}`, `Account rule: ${r.mode === 'fixed' ? 'fixed (' + r.label + ')' : r.mode}`));
    lines.push(t(`مشاريع محفوظة: ${store.projects().length} | AI: ${llm ? 'شغال' : 'مش متفعل (مفيش LLM_API_KEY)'}`, `Saved projects: ${store.projects().length} | AI: ${llm ? 'on' : 'off (no LLM_API_KEY)'}`));
    return lines.join('\n');
  }

  // ---------- session helpers ----------
  function newSession(extra = {}) {
    return { step: 'collect', projectId: null, name: '', fields: { details: '', price: '', location: '', deadline: '' }, recipients: [], account: null, drafts: [], customText: null, noImages: false, recapShown: false, ...extra };
  }
  const sessProject = () => (session.projectId ? store.getProject(session.projectId) : null);
  function bindProject(p) {
    session.projectId = p.id; session.name = p.name;
    for (const k of ['details', 'price', 'location', 'deadline']) if (!session.fields[k]) session.fields[k] = p[k] || '';
  }
  function setProjectFromQuery(q) {
    const m = matchProject(q);
    if (m.kind === 'found') { bindProject(m.project); return null; }
    if (m.kind === 'ambiguous') return t(`قصدك أنهي مشروع: ${m.names.map((n) => '«' + n + '»').join(' ولا ')}؟`, `Which project: ${m.names.map((n) => '«' + n + '»').join(' or ')}?`);
    const name = titleName(q);
    if (name) { session.name = name; session.projectId = null; }
    return null;
  }
  function missing() {
    const m = [];
    if (!session.name) m.push('project');
    if (!session.recipients.length) m.push('recipients');
    if (!sessProject()?.phrasing) for (const k of ['price', 'location', 'deadline']) if (!session.fields[k]) m.push(k);
    const ph = sessProject()?.phrasing;
    if (session.recipients.length <= 3 && !(ph && !ph.includes('{name}'))) session.recipients.forEach((r, i) => { if (!r.name) m.push('name' + (i + 1)); });
    return m;
  }
  function applyFields(act) {
    let changed = false;
    for (const [k, v] of Object.entries(act.fields || {})) if (['details', 'price', 'location', 'deadline'].includes(k) && v) { session.fields[k] = v; changed = true; }
    for (const [i, v] of Object.entries(act.names || {})) { const r = session.recipients[+i - 1]; if (r && v) { r.name = v; changed = true; } }
    return changed;
  }
  function positional(raw, miss) {
    const need = miss.filter((x) => x !== 'recipients' && x !== 'project');
    if (!need.length) return false;
    let parts = raw.split(/\n+/).map((s) => s.trim()).filter(Boolean);
    if (parts.length === 1 && need.length > 1) parts = raw.split(/[،;؛]|,(?=\s)/).map((s) => s.trim()).filter(Boolean);
    const val = need.length === 1 ? [raw.trim()] : parts.length === need.length ? parts : null;
    if (!val) return false;
    need.forEach((id, i) => {
      if (id.startsWith('name')) session.recipients[+id.slice(4) - 1].name = val[i];
      else session.fields[id] = val[i];
    });
    return true;
  }

  async function ask() {
    const miss = missing();
    const p = sessProject();
    const out = [];
    if (!session.recapShown && p) {
      session.recapShown = true;
      out.push(t(`عندي «${p.name}» محفوظ كده:`, `I have «${p.name}» saved:`) + '\n' + fmtProject({ ...p, ...Object.fromEntries(Object.entries(session.fields).filter(([, v]) => v)) }));
    } else if (!session.recapShown && session.name) {
      session.recapShown = true;
      out.push(t(`«${session.name}» مشروع جديد عندي، هحفظه.`, `«${session.name}» is new, I'll save it.`));
    }
    if (session.ambiguousAsk) { out.push(session.ambiguousAsk); session.ambiguousAsk = null; return [out.join('\n\n')]; }
    if (miss.length) {
      const labels = miss.map(fieldLabel);
      let q = t(`ناقصني: ${labels.join('، ')}.`, `I still need: ${labels.join(', ')}.`);
      if (miss.length > 1) q += '\n' + t('ابعتهم في رسالة واحدة (مثلاً: السعر 2 مليون، الموقع التجمع، آخر موعد 15 يناير) أو سطر لكل حاجة بالترتيب.', 'Send them in one message (e.g. price 2M, location New Cairo, deadline Jan 15) or one per line in this order.');
      out.push(q);
      return [out.join('\n\n')];
    }
    return [...out.length ? [out.join('\n\n')] : [], ...(await draftAndPreview())];
  }

  async function makeDrafts(instruction = null) {
    const p = sessProject();
    const out = [];
    let shared = null;
    for (let i = 0; i < session.recipients.length; i++) {
      const r = session.recipients[i];
      if (!r.name && !session.customText && !instruction) { // nameless bulk: one text for everyone
        if (!shared) { const w = await writer.write({ name: '', project: session.name, ...session.fields, phrasing: p?.phrasing || '' }); shared = { text: w.text, how: w.how }; }
        out.push({ number: r.number, name: '', ...shared }); continue;
      }
      const v = { name: r.name, project: session.name, ...session.fields, phrasing: p?.phrasing || '', instruction: instruction || undefined, previous: instruction ? session.drafts[i]?.text : undefined };
      if (session.customText) { out.push({ number: r.number, name: r.name, text: session.customText.replace(/\{name\}/g, r.name), how: 'yours' }); continue; }
      const w = await writer.write(v);
      out.push({ number: r.number, name: r.name, text: w.text, how: w.how });
    }
    session.drafts = out;
  }

  async function draftAndPreview(instruction = null) {
    await makeDrafts(instruction);
    session.step = 'confirm';
    return [preview()];
  }

  function preview() {
    const p = sessProject();
    const imgs = session.noImages ? 0 : (p ? p.images.length : 0);
    const pick = pickAccounts(session.recipients.length, session.account);
    const same = session.drafts.length > 3 && session.drafts.every((d) => d.text === session.drafts[0].text);
    const parts = same
      ? [`📩 ${t('إلى', 'To')} ${session.drafts.length} ${t('رقم', 'numbers')} (${session.drafts.slice(0, 3).map((d) => '+' + d.number).join(', ')} ...):\n──────\n${session.drafts[0].text}\n──────`]
      : session.drafts.map((d) => `📩 ${t('إلى', 'To')} +${d.number}${d.name ? ' (' + d.name + ')' : ''}:\n──────\n${d.text}\n──────`);
    const how = { ai: t('مكتوبة بالـAI', 'AI-written'), pinned: t('صياغتك المثبتة', 'your pinned wording'), template: t('قالب ثابت', 'fixed template'), yours: t('نصك', 'your text') }[session.drafts[0]?.how] || '';
    const from = pick.errors.length ? `⚠️ ${pick.errors.join(' / ')}` : t('هيتبعت من: ', 'Sending from: ') + [...new Set(pick.assign.map((a) => a.label + (a.number ? ' (+' + a.number + ')' : '')))].join(', ');
    return parts.join('\n\n') + `\n\n${imgs ? `📷 ${imgs} ${t('صور هتتبعت مع الرسالة', 'image(s) attached')}` : t('📷 من غير صور (ابعتها لو عايز)', '📷 no images (send some if you want)')}\n${from}${how ? ' | ' + how : ''}\n${store.settings.dryRun ? t('🧪 وضع التجربة شغال: مش هتتبعت فعلاً.\n', '🧪 Dry run is ON: nothing will really be sent.\n') : ''}` +
      t('\nقول "تمام" أبعت، أو عدّل (مثلاً: السعر 3 مليون / "خليها أقصر" / "من رقم 2")، أو "إلغاء".', '\nSay "ok" to send, or edit (e.g. price 3M / "make it shorter" / "from account 2"), or "cancel".');
  }

  async function approve() {
    const pick = pickAccounts(session.recipients.length, session.account);
    if (pick.errors.length) return [t(`مش هقدر أبعت دلوقتي: ${pick.errors.join(' / ')}`, `Can't send now: ${pick.errors.join(' / ')}`)];
    const p = store.upsertProject(session.name, session.fields);
    const imgs = session.noImages ? [] : store.imagePaths(p);
    const dry = store.settings.dryRun;
    store.setSettings({ rotateIndex: pick.rot });
    const jobs = session.drafts.map((d, i) => ({ account: pick.assign[i].label, accountNumber: pick.assign[i].number, number: d.number, name: d.name, project: session.name, text: d.text, images: imgs, dry, lang }));
    for (const d of session.drafts) store.addSample(d.text);
    sender.enqueue(jobs);
    const summary = jobs.length > 10 ? `${jobs.length} numbers ← ${[...new Set(jobs.map((j) => j.account))].join(', ')}` : jobs.map((j) => `• +${j.number}${j.name ? ' (' + j.name + ')' : ''} ← ${j.account}`).join('\n');
    session = null;
    return [t(`تمام ✅ «${p.name}» اتحفظ بالتفاصيل دي. ${dry ? '🧪 (تجربة) ' : ''}اتحط في الطابور ${jobs.length} رسالة بفاصل عشوائي بينهم:\n${summary}\nهبلغك لما كل واحدة تتبعت.`, `Done ✅ «${p.name}» saved. ${dry ? '🧪 (dry run) ' : ''}${jobs.length} message(s) queued with random delays:\n${summary}\nI'll tell you as each goes out.`)];
  }

  // ---------- main entry ----------
  async function handle(raw) {
    const c = clean(raw);
    if (!c) return [];
    if (config.fixedLang) lang = config.fixedLang; else if (hasArabic(c)) lang = 'ar'; else if (/[a-z]{3}/i.test(c)) lang = 'en';
    const { numbers, rest } = extractPhones(c);
    const step = session?.step || 'idle';
    const ctx = {
      step, missing: session ? missing().map(fieldLabel) : [], currentProject: session?.name || '',
      projectNames: store.projects().map((p) => p.name), accountLabels: accounts.list().flatMap((a) => [a.label, a.name].filter(Boolean)), hasNumbers: numbers.length > 0,
    };
    const nameRef = mentionedAccount(c);
    let restClean = rest;
    if (nameRef) { // the number's display name is not part of the offer/project name
      const nm = accounts.list().find((x) => x.label === nameRef)?.name || '';
      if (nm) restClean = rest.replace(new RegExp(nm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+'), 'i'), ' ');
    }
    const masked = numbers.length ? restClean + ' ' + numbers.map((_, i) => `<num${i + 1}>`).join(' ') : restClean;
    const act = await interpret(masked, ctx, llm, onError, restClean);
    act.nameRef = nameRef;
    return dispatch(act, c, numbers, rest);
  }

  async function dispatch(act, c, numbers, rest) {
    const acct = act.nameRef || resolveRefs(act.refs);
    switch (act.intent) {
      case 'help': return [helpText()];
      case 'status': return [statusText()];
      case 'accounts': return [accounts.list().map((a, i) => `${i + 1}. ${a.label}${a.number ? ' (+' + a.number + ')' : ''} — ${a.status} — ${sender.usedToday(a.label)}/${sender.cap(a.label)}`).join('\n') || t('مفيش أرقام', 'no accounts')];
      case 'list_projects': {
        const ps = store.projects();
        if (!ps.length) return [t('معنديش مشاريع محفوظة لسه. ابعتلي أول عرض أو "احفظ مشروع X: السعر.. الموقع.. الموعد.."', 'No saved projects yet.')];
        return [t(`المشاريع المحفوظة (${ps.length}):\n\n`, `Saved projects (${ps.length}):\n\n`) + ps.map(fmtProject).join('\n\n')];
      }
      case 'show_project': {
        const m = matchProject(act.project);
        if (m.kind === 'found') return [fmtProject(m.project)];
        if (m.kind === 'ambiguous') return [t(`قصدك: ${m.names.join(' ولا ')}؟`, `Which: ${m.names.join(' or ')}?`)];
        return [t('معنديش مشروع بالاسم ده.', "I don't have that project.")];
      }
      case 'delete_project': case 'delete_images': {
        const m = matchProject(act.project);
        if (m.kind !== 'found') return [m.kind === 'ambiguous' ? t(`قصدك: ${m.names.join(' ولا ')}؟`, `Which: ${m.names.join(' or ')}?`) : t('مش لاقي المشروع ده.', "Can't find that project.")];
        if (act.intent === 'delete_images') { store.clearImages(m.project.id); return [t(`مسحت صور «${m.project.name}».`, `Cleared images of «${m.project.name}».`)]; }
        if (session?.projectId === m.project.id) session = null;
        store.deleteProject(m.project.id);
        return [t(`مسحت مشروع «${m.project.name}» وصوره.`, `Deleted «${m.project.name}» and its images.`)];
      }
      case 'save_project': {
        const name = act.project || '';
        if (!name) return [t('اسم المشروع إيه؟', 'What is the project name?')];
        const p = store.upsertProject(name, act.fields);
        return [t('اتحفظ ✅\n', 'Saved ✅\n') + fmtProject(p) + '\n' + t('ابعت الصور في أي وقت واكتب اسم المشروع في الكابشن.', 'Send images any time with the project name as caption.')];
      }
      case 'set_phrasing': case 'clear_phrasing': {
        let p = act.project ? (() => { const m = matchProject(act.project); return m.kind === 'found' ? m.project : null; })() : sessProject();
        if (!p) return [t('أنهي مشروع؟ قول "ثبت الصياغة <اسم المشروع>: النص"', 'Which project? Say "pin wording <project>: text"')];
        store.upsertProject(p.name, { phrasing: act.intent === 'set_phrasing' ? act.phrasing : '' });
        if (session && session.step === 'confirm') { await makeDrafts(); return [t('اتثبتت. دي الرسالة بعد التعديل:', 'Updated. Here is the message:'), preview()]; }
        return [act.intent === 'set_phrasing' ? t(`ثبّتّ الصياغة لـ«${p.name}». لو فيها {name} هتتبدل باسم العميل.`, `Pinned wording for «${p.name}». {name} is replaced by the client's name.`) : t('شلت الصياغة المثبتة.', 'Pinned wording removed.')];
      }
      case 'show_log': {
        const which = acct || tokens(rest).map((x) => resolveAccount(x)).find(Boolean) || null;
        const l = store.recentLog(10, which);
        return [l.length ? l.join('\n\n') : t('السجل فاضي.', 'The log is empty.')];
      }
      case 'set_dry_run': {
        store.setSettings({ dryRun: act.toggle !== 'off' });
        return [store.settings.dryRun ? t('🧪 وضع التجربة شغال: مفيش حاجة هتتبعت فعلاً.', '🧪 Dry run ON: nothing will really be sent.') : t('الإرسال الفعلي شغال دلوقتي. الحد اليومي لكل رقم: ' + accounts.list().map((a) => `${a.label} ${sender.cap(a.label)}`).join('، '), 'Live sending is ON. Daily cap per account: ' + accounts.list().map((a) => `${a.label} ${sender.cap(a.label)}`).join(', '))];
      }
      case 'set_account_rule': {
        const mode = act.rule || 'fixed';
        if (mode === 'fixed' && !acct) return [t('أنهي رقم يبقى الافتراضي؟ (مثلاً: افتراضي رقم 2)', 'Which account should be the default? (e.g. default account 2)')];
        store.setSettings({ accountRule: mode === 'fixed' ? { mode, label: acct } : { mode } });
        return [mode === 'fixed' ? t(`تمام، الافتراضي دلوقتي ${acct}.`, `Default account is now ${acct}.`) : mode === 'rotate' ? t('هبدل بين الأرقام بالتناوب.', 'I will rotate between accounts.') : t('هختار الرقم الأقل استخداماً النهارده.', 'I will use the least-used account today.')];
      }
      case 'stop_queue': { const n = sender.cancelAll(); return [n ? t(`وقفت ${n} رسالة كانت في الطابور.`, `Cancelled ${n} queued message(s).`) : t('مفيش حاجة في الطابور.', 'Nothing in the queue.')]; }
    }
    // ---- session-bound intents ----
    if (session?.step === 'await_image_project') return imageProjectReply(act, c);
    if (session && (session.step === 'collect' || session.step === 'confirm')) return inSession(act, c, numbers, rest, acct);
    // ---- idle ----
    if (act.intent === 'send' || act.intent === 'mention') return startSend(act, numbers, acct);
    if (act.intent === 'cancel' || act.intent === 'approve') return [t('مفيش حاجة مستنية دلوقتي.', 'Nothing is waiting right now.')];
    return [t('مش فاهم تقصد إيه. عايز تبعت عرض (قولي من أنهي رقم، أنهي عرض، ولمين)، ولا تكتب عرض جديد (ابعتلي تفاصيل المشروع)؟', 'Not sure I got that. Do you want to send an offer (which number, which offer, to whom) or write a new one (send me the project details)?')];
  }

  async function startSend(act, numbers, acct) {
    if (numbers.length > config.maxPerRequest) return [t(`أقصى عدد أرقام في الطلب الواحد ${config.maxPerRequest}. ابعتلي أقل.`, `At most ${config.maxPerRequest} numbers per request.`)];
    session = newSession({ account: acct });
    session.recipients = numbers.map((n) => ({ number: n, name: '' }));
    const amb = act.project ? setProjectFromQuery(act.project) : null;
    session.ambiguousAsk = amb;
    applyFields(act);
    if (!session.name && !session.recipients.length && act.intent === 'mention') { session = null; return [t('مش لاقي مشروع بالاسم ده. اكتب "المشاريع" تشوف المحفوظ.', 'No such project. Type "projects" to see what I have.')]; }
    if (act.intent === 'mention' && !session.recipients.length && !sessProject()) {
      const name = session.name; session = null;
      return [t(`معنديش مشروع «${name}». لو عايز تبعته، ابعتلي رقم العميل والتفاصيل وأحفظه.`, `I don't have «${name}». Send me the client's number and details to start it.`)];
    }
    return ask();
  }

  async function inSession(act, c, numbers, rest, acct) {
    switch (act.intent) {
      case 'cancel': session = null; return [t('تمام، لغيت الطلب. مفيش حاجة اتبعتت.', 'Cancelled. Nothing was sent.')];
      case 'approve':
        if (session.step === 'confirm') return approve();
        break;
      case 'no_images': session.noImages = true; return session.step === 'confirm' ? [preview()] : ask();
      case 'rewrite': {
        if (session.step !== 'confirm') break;
        if (act.text) { session.customText = act.text; await makeDrafts(); return [preview()]; }
        if (!llm) return [t('تعديل الصياغة بالكلام محتاج مفتاح الـAI. تقدر تكتب "النص: ..." بنفسك.', 'Free-form rewording needs the AI key. You can write "text: ..." yourself.')];
        session.customText = null;
        return draftAndPreview(act.instruction);
      }
      default: break;
    }
    if (acct && acct !== session.account && (act.intent === 'fields' || session.step === 'confirm') ) session.account = acct;
    const miss = missing();
    let changed = false;
    if (miss.includes('recipients') && numbers.length) {
      if (numbers.length > config.maxPerRequest) return [t(`أقصى عدد ${config.maxPerRequest}.`, `Max ${config.maxPerRequest}.`)];
      session.recipients = numbers.map((n) => ({ number: n, name: '' })); changed = true;
    }
    if (miss.includes('project')) {
      const q = act.project || (act.intent === 'fields' && !Object.keys(act.fields).length ? act.raw : '');
      if (q) { session.ambiguousAsk = setProjectFromQuery(q); changed = true; }
    }
    if (applyFields(act)) changed = true;
    else if (act.intent === 'fields' && act.raw && !changed) changed = positional(act.raw.replace(/<num\d>/g, '').trim() || act.raw, missing());
    if (acct && acct === session.account) changed = changed || true;
    if (session.step === 'confirm' && !changed && act.intent !== 'fields') return [t('مش فاهم التعديل. تقدر تقول "تمام" أو "إلغاء" أو تعدّل حاجة (السعر/الموقع/الموعد/الاسم/النص).', "Didn't get that edit. Say ok / cancel, or change a field (price/location/deadline/name/text).")];
    if (session.step === 'confirm' && changed) { session.customText = null; session.step = 'collect'; }
    if (!changed && missing().length) return [t('لسه مش واصلني الناقص. ', 'Still missing details. ') + (await ask()).join('\n')];
    return ask();
  }

  // ---------- images ----------
  async function handleImages(files, caption = '') {
    if (!files.length) return [];
    const cap = clean(caption);
    if (cap && hasArabic(cap)) lang = 'ar';
    const kv = parseKeyed(cap, ['price', 'location', 'deadline', 'details']);
    const q = kv.head;
    if (!(q && contentTokens(q).length) && addPendingImages(files)) return [];
    let target = null;
    if (q && contentTokens(q).length) {
      const m = matchProject(q);
      if (m.kind === 'found') target = m.project;
      else if (m.kind === 'none') target = store.upsertProject(titleName(q));
      else return [t(`قصدك أنهي مشروع: ${m.names.join(' ولا ')}؟ ابعت الصور تاني مع الاسم.`, `Which project: ${m.names.join(' or ')}? Send again with the name.`)];
    } else if (session && (session.step === 'collect' || session.step === 'confirm') && session.name) {
      target = sessProject() || store.upsertProject(session.name);
      session.projectId = target.id;
    }
    if (!target) {
      session = newSession({ step: 'await_image_project', pendingFiles: files, recipients: [] });
      return [t(`وصلتني ${files.length} صور. دي لأنهي مشروع؟`, `Got ${files.length} image(s). Which project are they for?`)];
    }
    return saveImages(target, files, kv.fields);
  }

  async function saveImages(target, files, fields = {}) {
    for (const f of files) store.addImage(target.id, f.buffer, f.mime);
    if (Object.keys(fields).length) store.upsertProject(target.name, fields);
    const p = store.getProject(target.id);
    let out = t(`📷 حفظت ${files.length} صور في «${p.name}» (الإجمالي ${p.images.length}). هتتبعت تلقائي مع أي عرض للمشروع ده.`, `📷 Saved ${files.length} image(s) in «${p.name}» (${p.images.length} total). They'll attach to every send for this project.`);
    if (session && session.step === 'confirm' && session.projectId === p.id) return [out, preview()];
    return [out];
  }

  async function imageProjectReply(act, c) {
    if (act.intent === 'cancel') { session = null; return [t('تمام، تجاهلت الصور.', 'OK, ignored the images.')]; }
    const files = session.pendingFiles;
    const q = act.project || c;
    const m = matchProject(q);
    let target;
    if (m.kind === 'found') target = m.project;
    else if (m.kind === 'ambiguous') return [t(`قصدك: ${m.names.join(' ولا ')}؟`, `Which: ${m.names.join(' or ')}?`)];
    else { const name = titleName(q); if (!name) return [t('اسم المشروع إيه؟', 'Project name?')]; target = store.upsertProject(name); }
    session = null;
    return saveImages(target, files);
  }

  // Extra images arriving while waiting for the project name join the pending set.
  function addPendingImages(files) { if (session?.step === 'await_image_project') { session.pendingFiles.push(...files); return true; } return false; }

  // Structured confirmation card for the dashboard.
  function card() {
    if (!session || session.step !== 'confirm') return null;
    const pick = pickAccounts(session.recipients.length, session.account);
    const p = sessProject();
    const label = pick.assign[0]?.label || session.account || null;
    const a = label ? accounts.list().find((x) => x.label === label) : null;
    const first = (session.drafts[0]?.text || '').split('\n').find((l) => l.trim()) || '';
    return {
      account: a ? (a.name || a.label) : null, number: a?.number || '', offer: session.name, recipients: session.recipients.length,
      firstLine: first, text: session.drafts[0]?.text || '', images: session.noImages ? 0 : (p ? p.images.length : 0),
      dryRun: store.settings.dryRun, remainingToday: label ? sender.remaining(label) : null, errors: pick.errors,
    };
  }
  const confirm = async () => (session && session.step === 'confirm' ? approve() : [t('مفيش حاجة مستنية تأكيد.', 'Nothing is waiting for confirmation.')]);
  const cancel = () => { session = null; return [t('تمام، لغيت الطلب. مفيش حاجة اتبعتت.', 'Cancelled. Nothing was sent.')]; };
  return { card, confirm, cancel, handle, handleImages, addPendingImages, get session() { return session; } };
}
