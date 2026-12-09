// Field parsing for replies like "السعر 2 مليون، الموقع التجمع" or "price: 2M".
import { fold } from './text.js';

export const FIELD_KEYS = {
  price: ['سعر', 'السعر', 'price', 'cost', 'ثمن', 'بكام'],
  location: ['الموقع', 'موقع', 'المكان', 'مكان', 'المنطقه', 'منطقه', 'location', 'place', 'area'],
  deadline: ['اخر موعد', 'اخر ميعاد', 'الموعد', 'ميعاد', 'معاد', 'ديدلاين', 'الديدلاين', 'deadline', 'valid until', 'until', 'ينتهي', 'ساري لحد', 'لحد', 'حتي'],
  details: ['التفاصيل', 'تفاصيل', 'details', 'مواصفات', 'المواصفات', 'وصف', 'الوصف', 'description'],
  name: ['الاسم', 'اسمه', 'اسمها', 'باسم', 'اسم', 'name', 'العميل', 'client'],
  text: ['النص', 'نص', 'الرساله', 'رساله', 'text', 'message'],
};

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+');

// Returns { fields: {price:..., name1:...}, head } where head is the text before the first key.
export function parseKeyed(cleanText, allowed = Object.keys(FIELD_KEYS)) {
  const f = fold(cleanText);
  const alts = [];
  for (const field of allowed) for (const k of FIELD_KEYS[field]) alts.push({ field, k: fold(k) });
  alts.sort((a, b) => b.k.length - a.k.length);
  const re = new RegExp(`(^|[\\s،,؛;:\\n])(${alts.map((a) => esc(a.k)).join('|')})(?:\\s*(\\d)(?=\\s*[:：=\\-]|\\s|$))?(?=\\s*[:：=\\-]|\\s|$)`, 'g');
  const hits = [];
  let m;
  while ((m = re.exec(f))) {
    const keyStart = m.index + m[1].length;
    const word = m[2];
    const field = alts.find((a) => fold(a.k).replace(/ /g, '') === word.replace(/\s+/g, '') )?.field;
    hits.push({ field, idx: m[3], keyStart, valStart: m.index + m[0].length });
  }
  const fields = {};
  hits.forEach((h, i) => {
    const end = i + 1 < hits.length ? hits[i + 1].keyStart : cleanText.length;
    let v = cleanText.slice(h.valStart, end).replace(/^[\s:：=\-]+/, '').replace(/[\s،,؛;.]+$/, '').trim();
    if (!v) return;
    const key = h.field === 'name' ? 'name' + (h.idx || '') : h.field;
    if (!(key in fields)) fields[key] = v;
  });
  const head = hits.length ? cleanText.slice(0, hits[0].keyStart).trim() : cleanText.trim();
  return { fields, head, found: hits.length > 0 };
}

const SHORT = (s) => fold(s).replace(/[^\p{L}\p{N}\s👍✅👌]/gu, ' ').split(/\s+/).filter(Boolean);
const APPROVE = new Set(['تمام', 'ايوه', 'ايوا', 'اه', 'اها', 'ماشي', 'موافق', 'اوكي', 'اوك', 'ok', 'okay', 'yes', 'y', 'send', 'go', 'ابعت', 'ابعته', 'ابعتو', 'ابعتهم', 'بعت', 'ارسل', 'ارسله', 'اكيد', 'نعم', 'يلا', 'خلاص', 'تمام', 'كده', 'صح', 'confirm', 'تاكيد', 'ابعتها', '👍', '✅', '👌', 'جامد', 'حلو', 'عظيم', 'ممتاز', 'good', 'perfect', 'great', 'sure', 'yep', 'yeah']);
const CANCEL = new Set(['الغي', 'الغاء', 'الغيه', 'لا', 'لأ', 'لاء', 'كانسل', 'cancel', 'no', 'nope', 'stop', 'وقف', 'سيبك', 'سيب', 'مش', 'عايز', 'عاوز', 'نسيت', 'forget', 'abort', 'ملغي', 'خلاص', 'مش_دلوقتي']);
export function isApprove(text) {
  const t = SHORT(text);
  if (!t.length || t.length > 3) return false;
  if (t.includes('خلاص') && t.length > 1) return false;
  return t.every((w) => APPROVE.has(w)) && !(t.length === 1 && t[0] === 'خلاص');
}
export function isCancel(text) {
  const t = SHORT(text);
  if (!t.length || t.length > 3) return false;
  if (t.join(' ') === 'خلاص') return true;
  if (isApprove(text)) return false;
  const joined = t.join(' ');
  if (/^(لا|لأ|no)\s+(الغي|الغاء|cancel|stop|سيبك)/.test(joined)) return true;
  return t.every((w) => CANCEL.has(w));
}
