// Text helpers: Arabic/English normalisation and phone parsing. No dependencies.
const AR = '٠١٢٣٤٥٦٧٨٩';
const FA = '۰۱۲۳۴۵۶۷۸۹';
export const normDigits = (s) => s.replace(/[٠-٩]/g, (d) => AR.indexOf(d)).replace(/[۰-۹]/g, (d) => FA.indexOf(d));
// clean: digits to ASCII, strip diacritics/tatweel/direction marks. Keeps letters as typed.
export const clean = (s) =>
  normDigits(String(s ?? '')).replace(/[\u064B-\u0652\u0640\u200e\u200f\u202a-\u202e]/g, '').replace(/\r/g, '').trim();
// fold: 1:1 character folding (same length as clean) so indexes line up.
export const fold = (s) =>
  s.toLowerCase().replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي');
export const hasArabic = (s) => /[\u0600-\u06FF]/.test(s);
export const tokens = (s) => fold(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

export function normalizePhone(raw) {
  let intl = /^\s*\+/.test(raw);
  let d = raw.replace(/\D/g, '');
  if (d.startsWith('00')) { d = d.slice(2); intl = true; }
  if (!intl) {
    if (/^0\d{10}$/.test(d)) d = '20' + d.slice(1); // Egyptian local 01x...
    else if (/^1[0125]\d{8}$/.test(d)) d = '20' + d; // Egyptian without leading 0
    else if (d.startsWith('0')) return null;
  }
  if (d.startsWith('20') && d.length !== 12) return null;
  return /^[1-9]\d{9,14}$/.test(d) ? d : null;
}

// Finds phone numbers in free text. Returns {numbers, rest}. Never guesses: a token only
// counts as a number if it normalises to a valid international number.
export function extractPhones(text) {
  const spaced = text.replace(/([\u0600-\u06FF])(\+?\d)/g, '$1 $2');
  const toks = spaced.split(/\s+/).filter(Boolean);
  const numeric = (t) => /^\+?[\d\-().]+$/.test(t) && /\d/.test(t);
  const numbers = [];
  const rest = [];
  for (let i = 0; i < toks.length; i++) {
    if (numeric(toks[i])) {
      let merged = '';
      let found = null;
      for (let k = i; k < Math.min(toks.length, i + 4) && numeric(toks[k]); k++) {
        merged += toks[k];
        const n = normalizePhone(merged);
        if (n) { found = { n, end: k }; break; }
      }
      if (found) {
        if (!numbers.includes(found.n)) numbers.push(found.n);
        i = found.end;
        continue;
      }
    }
    rest.push(toks[i]);
  }
  return { numbers, rest: rest.join(' ') };
}

export const displayNumber = (n) => '+' + n;
