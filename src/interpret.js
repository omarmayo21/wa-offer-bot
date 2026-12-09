// Turns one admin message into a structured "act". LLM first (if configured), rule-based fallback.
// Phone numbers never go through the LLM: the engine extracts them with a regex and masks them here.
import { fold, tokens } from './text.js';
import { parseKeyed, isApprove, isCancel, FIELD_KEYS } from './parse.js';

export const INTENTS = ['help', 'status', 'accounts', 'list_projects', 'show_project', 'delete_project', 'delete_images', 'save_project', 'send', 'mention', 'approve', 'cancel', 'stop_queue', 'fields', 'rewrite', 'set_dry_run', 'set_account_rule', 'set_phrasing', 'clear_phrasing', 'show_log', 'no_images', 'chat'];

const STOP = new Set(['these', 'those', 'numbers', 'following', 'list', 'below', 'them', 'all', 'ارقام', 'الارقام', 'دول', 'دي', 'دى', 'التالية', 'القائمة', 'تحت', 'كلهم', 'ابعت', 'ابعتلي', 'ابعته', 'ابعتها', 'ابعتهولي', 'بعت', 'ارسل', 'ارسلي', 'send', 'message', 'msg', 'عرض', 'العرض', 'offer', 'مشروع', 'المشروع', 'project', 'ل', 'له', 'ليه', 'لها', 'to', 'for', 'علي', 'رقم', 'الرقم', 'number', 'اسمه', 'اسمها', 'اسم', 'باسم', 'name', 'named', 'و', 'and', 'عميل', 'العميل', 'client', 'عايز', 'عاوز', 'اني', 'انا', 'لو', 'ممكن', 'من', 'from', 'via', 'using', 'ب', 'وريني', 'ورني', 'ده', 'دا', 'هذا', 'ان', 'the', 'a', 'my', 'بتاع', 'بتاعت', 'يا', 'باشا', 'صور', 'الصور', 'يلا', 'لحد', 'حاجه', 'عن', 'في', 'فى']);
export const stopWords = STOP;
export const contentTokens = (s) => tokens(s).filter((t) => !STOP.has(t));

const SEND_VERB = /(^|\s)(ابعت\S*|بعت\S*|ارسل\S*|send|message|text)(\s|$)/;

function accountRefs(f) {
  const refs = [];
  const re = /(?:^|\s)(?:من|from|via|using|عن طريق)\s+(?:رقم|حساب|الرقم|الحساب|number|account|acc)?\s*(\S+)/g;
  let m;
  while ((m = re.exec(f))) refs.push(m[1]);
  const re2 = /(?:^|\s)(?:رقم|حساب|number|account)\s+(\S+)/g;
  while ((m = re2.exec(f))) refs.push(m[1]);
  return refs;
}

export function interpretRules(c, ctx = {}) {
  const f = fold(c);
  const act = { intent: 'chat', project: '', fields: {}, names: {}, refs: accountRefs(f) };
  const step = ctx.step || 'idle';
  const inSession = step === 'collect' || step === 'confirm';
  const kv = parseKeyed(c, ['price', 'location', 'deadline', 'details', 'name']);
  const known = new Set([...(ctx.accountLabels || []).map((l) => fold(l)), 'اول', 'الاول', 'التاني', 'تاني', 'التالت', 'second', 'first', 'third']);
  const stripAcct = (v) => v.replace(/\s+(?:من|from|via)\s+(?:رقم|حساب|number|account)?\s*(\S+)$/i, (all, r) => (known.has(fold(r)) || /^\d+$/.test(r) ? '' : all)).trim();
  const pull = () => {
    for (const [k, v0] of Object.entries(kv.fields)) {
      const v = stripAcct(v0);
      if (!v) continue;
      if (k.startsWith('name')) act.names[k.slice(4) || '1'] = v; else act.fields[k] = v;
    }
  };

  if (step !== 'idle' && isCancel(c)) return { ...act, intent: 'cancel' };
  if (step === 'confirm' && isApprove(c)) return { ...act, intent: 'approve' };
  if (/^(help|\?|مساعده|الاوامر|اوامر|commands|ايه اللي تقدر|تعمل ايه)/.test(f)) return { ...act, intent: 'help' };
  if (/^(status|الحاله|حاله|ستاتس|settings|الاعدادات)(\s|$)/.test(f)) return { ...act, intent: 'status' };
  if (/^(الارقام|ارقامي|accounts|numbers|الحسابات)(\s|$)/.test(f)) return { ...act, intent: 'accounts' };
  if (/(^|\s)(المشاريع|مشاريعي|projects|my projects)(\s|$)/.test(f) && !SEND_VERB.test(f)) return { ...act, intent: 'list_projects' };
  let m;
  if ((m = f.match(/^(?:ثبت|pin)\s+(?:الصياغه|الصيغه|phrasing|wording|النص)\s*(?:لل?مشروع|for)?\s*([^:：]*?)\s*[:：]\s*([\s\S]+)$/))) {
    const idx = c.search(/[:：]/);
    return { ...act, intent: 'set_phrasing', project: m[1], phrasing: c.slice(idx + 1).trim() };
  }
  if ((m = f.match(/^(?:شيل|الغي|clear|remove)\s+(?:الصياغه|الصيغه|phrasing|wording)\s*(.*)$/))) return { ...act, intent: 'clear_phrasing', project: m[1] };
  if ((m = f.match(/^(?:امسح|احذف|delete|clear|شيل|remove)\s+(?:كل\s+)?(?:الصور|صور|images|photos)\s*(?:بتاع\w*|ل\w*|of|for)?\s*(.*)$/))) return { ...act, intent: 'delete_images', project: m[1] };
  if ((m = f.match(/^(?:احذف|امسح|delete|remove)\s+(?:مشروع|project)?\s*(.+)$/)) && !inSession) return { ...act, intent: 'delete_project', project: m[1] };
  if ((m = f.match(/^(?:تفاصيل|show|ورني|وريني|اعرضلي|details|اعرض)\s+(?:مشروع|project|عن)?\s*(.+)$/))) return { ...act, intent: 'show_project', project: m[1] };
  if (/^(سجل|السجل|log|logs|history|اللي اتبعت|اخر اللي اتبعت)(\s|$)/.test(f) && !/(مشروع|project)/.test(f)) return { ...act, intent: 'show_log' };
  if (/(تجربه|dry[\s-]?run|الارسال الفعلي|الفعلي|live mode|go live|real send)/.test(f) && !inSession) {
    const off = /(اقفل|وقف|ايقاف|الغ|عطل|off|disable|stop|فعلي|حقيقي|live|real)/.test(f) && !/(شغل|فعل|on|enable)\s+(وضع\s+)?(ال)?(تجربه|dry)/.test(f);
    return { ...act, intent: 'set_dry_run', toggle: off ? 'off' : 'on' };
  }
  if (!inSession && (/(افتراضي|default)/.test(f) || /(بالتناوب|rotate|round[\s-]?robin|الاقل استخداما|الاقل|least)/.test(f))) {
    const mode = /(بالتناوب|rotate|round)/.test(f) ? 'rotate' : /(الاقل|least)/.test(f) ? 'least' : 'fixed';
    return { ...act, intent: 'set_account_rule', rule: mode };
  }
  if (!inSession && /^(وقف|stop|وقف الارسال|stop all|الغي الكل)$/.test(f.trim())) return { ...act, intent: 'stop_queue' };
  if (inSession && /(من غير|بدون|without|no)\s+(صور|الصور|images|photos)/.test(f)) return { ...act, intent: 'no_images' };
  if ((m = f.match(/^(?:احفظ|save|ضيف|اضف|add)\s+(?:مشروع|project|عرض|offer)?\s*(.+)$/)) && !inSession) {
    pull();
    const head = kv.head.replace(/^\S+\s+(?:مشروع|project|عرض|offer)?\s*/i, '').replace(/[:：]\s*$/, '');
    return { ...act, intent: 'save_project', project: head.split(/\s+/).filter((w) => !STOP.has(fold(w))).join(' ') };
  }
  if (inSession) {
    if (step === 'confirm' && kv.found) {
      const textKv = parseKeyed(c, ['text']);
      if (textKv.found && textKv.fields.text) return { ...act, intent: 'rewrite', text: textKv.fields.text };
    }
    if (kv.found) { pull(); return { ...act, intent: 'fields' }; }
    return { ...act, intent: 'fields', raw: c };
  }
  if (step === 'await_image_project') return { ...act, intent: 'mention', project: contentTokens(c).length ? c : '' };
  // idle: a send request, or just naming a project
  pull();
  const headWords = kv.head.split(/\s+/).filter((w) => w && !STOP.has(fold(w)) && !/^(من|from|via|using|ب|بـ)$/.test(fold(w)));
  // drop an account clause ("من رقم 2") from the project name
  const projectWords = [];
  for (let i = 0; i < headWords.length; i++) {
    const w = fold(headWords[i]);
    if (act.refs.includes(w)) continue;
    projectWords.push(headWords[i]);
  }
  act.project = projectWords.join(' ');
  act.intent = SEND_VERB.test(f) || ctx.hasNumbers ? 'send' : 'mention';
  return act;
}

const SYSTEM = `You are the language-understanding layer of a private WhatsApp assistant for ONE user (the owner, an Egyptian salesman/broker). He writes in Egyptian Arabic, English or a mix, often informally.
Turn his message into ONE JSON object. Output JSON only. Schema:
{"intent": one of ${JSON.stringify(INTENTS)},
 "project": "project/offer name as he said it, else empty",
 "fields": {"price":"","location":"","deadline":"","details":""},   // only values he actually gave
 "names": {"1":"client name for recipient 1","2":"..."},          // only if he gave names
 "account": "which of his WhatsApp numbers/accounts he asked to send from (label, ordinal or last digits), else empty",
 "toggle": "on|off (set_dry_run only; 'off' = real sending, 'on' = test mode)",
 "rule": "fixed|rotate|least (set_account_rule only)",
 "target": "project name for show/delete/pin actions",
 "phrasing": "exact wording he wants pinned for a project (set_phrasing only)",
 "instruction": "how he wants the draft changed, e.g. shorter, more formal (rewrite only)",
 "text": "full replacement message text if he dictated one (rewrite only)"}
Rules: never invent values; copy prices/dates/locations exactly as he wrote them; phone numbers appear masked as <num1>, <num2>; the word client numbers are never needed from you.
Intents: send = he wants to send an offer to someone (even with just a project name and a number); mention = he just names a project / asks what you have on it; approve/cancel only when a draft is waiting (state.step = confirm) or something is pending; fields = he is giving offer details or client names (answering what is missing, or editing before sending); rewrite = wants the draft wording changed; stop_queue = stop messages waiting to be sent; chat = anything else.
When state.missing lists items and his reply has no labels, map his values to those items in order.`;

function sanitize(o) {
  const s = (v, n = 400) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
  const act = { intent: INTENTS.includes(o?.intent) ? o.intent : 'chat', project: s(o?.project, 120), fields: {}, names: {}, refs: [], target: s(o?.target, 120) };
  for (const k of ['price', 'location', 'deadline', 'details']) { const v = s(o?.fields?.[k]); if (v) act.fields[k] = v; }
  for (const [k, v] of Object.entries(o?.names || {})) { const n = s(v, 80); if (n && /^[1-9]$/.test(k)) act.names[k] = n; }
  if (s(o?.account, 40)) act.refs.push(fold(s(o.account, 40)));
  if (o?.toggle === 'on' || o?.toggle === 'off') act.toggle = o.toggle;
  if (['fixed', 'rotate', 'least'].includes(o?.rule)) act.rule = o.rule;
  if (s(o?.phrasing, 1500)) act.phrasing = s(o.phrasing, 1500);
  if (s(o?.instruction, 300)) act.instruction = s(o.instruction, 300);
  if (s(o?.text, 1500)) act.text = s(o.text, 1500);
  if (act.target && !act.project) act.project = act.target;
  return act;
}

export async function interpret(masked, ctx, llm, onError = () => {}, plain = masked) {
  if (llm) {
    try {
      const state = { step: ctx.step || 'idle', missing: ctx.missing || [], currentProject: ctx.currentProject || '' };
      const user = JSON.stringify({ message: masked, state, projects: ctx.projectNames || [], accounts: ctx.accountLabels || [] });
      const act = sanitize(await llm.json(SYSTEM, user));
      act.via = 'llm';
      // Safety: approve/cancel only make sense with something pending.
      if (act.intent === 'approve' && ctx.step !== 'confirm') act.intent = 'chat';
      if (act.intent === 'cancel' && (ctx.step || 'idle') === 'idle') act.intent = 'chat';
      return act;
    } catch (e) { onError(e); }
  }
  const act = interpretRules(plain, ctx);
  act.via = 'rules';
  return act;
}
