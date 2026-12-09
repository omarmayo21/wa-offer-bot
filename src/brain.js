// The chat brain. Two jobs the old command parser could not do well:
//  1) copywriting: turn messy project details into three genuinely different client messages;
//  2) understanding what he means and asking ONE short question when it cannot tell.
// Everything that actually sends stays in the deterministic engine (number from regex, confirmation card).
import { extractPhones } from './text.js';

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const west = (s) => String(s || '').replace(/[٠-٩]/g, (d) => AR_DIGITS.indexOf(d)).replace(/[٫]/g, '.').replace(/[٬،]/g, ',');
// every number token (like 2.5, 15, 4000000) that appears in a text, thousands commas removed
export const numTokens = (s) => (west(s).replace(/(\d),(?=\d{3}\b)/g, '$1').match(/\d+(?:\.\d+)?/g) || []);

const ANGLES = { direct: 'مباشرة وقصيرة', value: 'تبدأ بالقيمة', warm: 'دافية وشخصية' };

export const COPY_SYSTEM = `إنت كاتب رسائل مبيعات واتساب لسمسار عقاري مصري. صاحب الشغل هيديك تفاصيل مشروع (مكتوبة بسرعة وممكن تبقى مش مرتبة) وإنت تكتب الرسالة اللي هيبعتها لعميل.

الأهم: أي اسم (اسم مطور، اسم مشروع، اسم نادي أو منطقة)، أي سعر، تاريخ، مساحة أو نسبة لازم تتنسخ بالحرف من كلامه. لو الاسم مش موجود في كلامه ماتكتبهوش ولا تخمنه. الأحسن تسيبه.

اكتب 3 نسخ مختلفة في الشكل والزاوية، مش نفس القايمة بترتيب تاني:
1) direct: سطر بولد (المشروع والموقع)، وبعدين ٤ نقط بالكتير: أهم الأرقام (الأسعار، طريقة الدفع، الاستلام). كل نقطة حقيقة واحدة.
2) value: تفتتح بفقرة من سطرين نثريين بتحكي أقوى ميزة حقيقية (مثلاً: مفيش شقق خالص، أو أول صف على النادي، أو المرحلة الأولى خلصت). وبعدها ٣ نقط بالكتير، من غير سطر موقع.
3) warm: قصيرة ودافية. تبدأ بسبب حقيقي إنك بتكتبله (مشروع جديد نزل، عرض إطلاق، وحدات محدودة) مش بإسم المشروع، ومش بادعاء إن بينكم كلام قديم. وبعدها ٣ نقط بالكتير.

شكل الرسالة على واتساب (لازم يظهر منسق):
- التحية "أهلاً بحضرتك" من غير اسم، وبعدها سطر فاضي.
- بولد بالنجمة قبل وبعد السطر بالظبط من غير مسافة جوه النجوم: *مشروع كذا، أول صف على كذا*. ماتستخدمش ** ولا عناوين # ولا شرطة - ولا روابط.
- النقط كل واحدة في سطر وتبدأ بـ "• ". السعر وطريقة الدفع كل واحد في سطره.
- لو فيه عرض إطلاق أو ميزة خاصة، سطره لوحده بالبولد (ده الخطاف) وسطر فاضي قبله وسطر فاضي بعده. كل نقطة حقيقة واحدة بس، ماتدمجش حقيقتين في نقطة.
- سطر فاضي قبل السؤال الأخير، والسؤال في سطر لوحده.
- طول الرسالة كلها من ٩٠ لـ ١٣٠ كلمة. مش أكتر.
- إيموجي واحد بالكتير، في آخر سطر الخطاف أو آخر السؤال، ولو ينفع بس. مفيش إيموجي موبايل ولا رسم بياني.
- السؤال الأخير زي ما إنسان بيسأل: "تحب أبعتلك البروشور والوحدات المتاحة؟" أو "أظبطلك معاينة الأسبوع ده؟". ممنوع الكلام الرسمي المتقعر.

قواعد صارمة:
- ماتغيرش رقم، ماتقرّبش، ماتجمعش ولا تطرح، وماتضيفش خصم أو ميزة ماتقالتش.
- ممنوع تختصر أي وحدة أو عملة: اكتب "مليون" مش "م"، و"متر" مش "م²"، و"سنة" أو "سنين" كاملة. الصح: "من 12.5 لـ 15.5 مليون"، الغلط: "12.5-15.5م".
- في نسخة direct كل نوع وحدة لازم يبقى معاه مساحته وسعره في نفس النقطة: "تاون هاوس 295 متر من 12.5 لـ 15.5 مليون". نفس الكلام للتوين والستاند ألون.
- ممنوع أي كلام عن الندرة أو الحصرية مش موجود بالحرف في كلامه: "محدود"، "الوحدات محدودة"، "آخر وحدات"، "لحق"، "فرصة"، "حصري"، "نادر"، "الكمية". لو مش في كلامه ماتكتبهوش.
- سعر المشروع نطاق واحد لكل المشروع، مش سعر الوحدة: اكتب "الأسعار من 2 مليون لـ 3.2 مليون" في نقطة، والمساحات في نقطة تانية. وماتربطش مساحة واحدة بسعر النطاق كأنها سعرها، إلا لو هو قال سعر كل نوع.
- ممنوع أي تفخيم أو مقارنة مش موجودة بالحرف في كلامه: "أول"، "أفضل"، "أرخص"، "أقوى"، "أكبر"، "أجمل"، "وحيد"، "مفيش زيها"، "فرصة". لو الكلمة مش في كلامه ماتكتبهاش، ومتقولش إن المشروع الأول ولا الأفضل ولا الأرخص.
- ممنوع "افتكرتك لما شفت" أو "افتكرتك لما قلت" أو أي ادعاء بكلام قديم بينكم. العميل ممكن ميكونش كلمك قبل كده.
- كل نسخة لازم تشيل نفس العرض كامل: لو المساحات نطاق أو أنواع، اكتب النطاق أو الأنواع كلها في النسخة نفسها. ممنوع تختار مساحة واحدة وتحطها كأنها العرض كله. لو قال "12.5 لـ 15.5 مليون" اكتبها زيها.
- كلام مصري طبيعي ومحترم. ممنوع الكليشيهات: "فرصة ما تتعوضش"، "لقطة"، "الحق"، "نقدم لحضرتك"، وأي مبالغة.
- لو السعر أو الموقع ناقص، ماتخترعوش: رجّع missing.

رجّع JSON بس:
{"project":"اسم المشروع زي ما قاله","record":{"location":"","price":"نطاق الأسعار زي ما اتقال","deadline":"التسليم أو آخر موعد زي ما اتقال","details":"أهم النقط في سطور قصيرة زي ما اتقالت"},"missing":[],"variants":[{"angle":"direct","text":""},{"angle":"value","text":""},{"angle":"warm","text":""}]}`;

export const ROUTER_SYSTEM = `إنت العقل اللي بيفهم رسايل صاحب الشغل (سمسار عقاري مصري، بيكتب بالمصري والإنجليزي ومخلط) في لوحة تحكم بوت واتساب بتاعته. بيتكلم بكلمات زي: رقم، عرض، لستة أرقام، ابعت، من B&B، من My Business.
أنهي إجراء عايزه؟ رجّع JSON واحد بس:
{"action":"write|engine|ask|chat","question":"","reply":""}
- write: بيديك تفاصيل مشروع أو بيطلب تكتبله رسالة/عرض/صياغة لعميل (حتى لو الكلام مش مرتب). ده الأهم.
- engine: بيطلب إرسال لأرقام، أو بيتكلم عن عرض محفوظ، أو أمر زي السجل/الحالة/المشاريع/الإلغاء/التأكيد. أي حاجة فيها أرقام موبايل ورغبة في الإرسال.
- ask: مش متأكد قصده إيه. اكتب في question سؤال واحد قصير ومحدد (مش "ممكن توضح؟").
- chat: سلام أو سؤال عام. اكتب في reply رد قصير بالمصري.
أمثلة من كلامه الحقيقي:
"from B&B send the Murooj offer to these 50 numbers" => engine
"from My Business take these five numbers and send them the Murooj offer" => engine
"مشروع المروج التجمع الخامس شقق 120 متر بسعر 2 مليون استلام فوري والتشطيب سوبر لوكس" => write
"اكتبلي رسالة لعميل عن شقة في الشيخ زايد 3 غرف" => write
"السجل" => engine
عرض بدون مكان أو سعر مش لازم تسأل عليه، الكاتب هو اللي بيسأل.`;

const CMD = /^(?:السجل|الحاله|الحالة|المشاريع|العروض|الغاء|إلغاء|الغي|ألغي|اكد|أكد|تمام|ايوه|أيوه|اه|لا|وقف|مساعده|مساعدة|status|log|help|cancel|confirm|stop|yes|no|ok)\s*[.!؟]*$/i;
const looksPick = (t) => {
  const s = west(t).trim();
  const m = /^(?:(?:اختار|خد|عايز|هاخد|ده|دي|النسخة|نسخة|رقم)\s*)*(?:(?:ال)?(1|2|3|اول|أول|تاني|ثاني|تالت|ثالث)(?:\s*(?:ده|دي|دا|بس))?)\s*[.!؟]*$/i.exec(s);
  if (!m) return 0;
  return { '1': 1, اول: 1, أول: 1, '2': 2, تاني: 2, ثاني: 2, '3': 3, تالت: 3, ثالث: 3 }[m[1]] || 0;
};
const looksMore = (t) => /(اكتب(ها|هم)?\s*(تاني|تانيه|من جديد)|غيرهم|نسخ\s*(تانية|جديدة)|مش\s*عاجب|تاني\b|مرة\s*تانية|جرب\s*غيرها)/.test(t) && t.length < 80;

// "the Malaz offer" must find «ملاذ ڤيلات». Compare consonant skeletons: vowels and h dropped,
// Arabic letters mapped to Latin, so malaz ~ ملاذ and vilat ~ ڤيلات.
const AR2LAT = { ب:'b', ت:'t', ث:'t', ج:'g', ح:'h', خ:'k', د:'d', ذ:'z', ر:'r', ز:'z', س:'s', ش:'s', ص:'s', ض:'d', ط:'t', ظ:'z', ع:'a', غ:'g', ف:'f', ق:'k', ك:'k', ل:'l', م:'m', ن:'n', ه:'h', و:'w', ي:'y', ى:'y', ة:'h', ء:'', أ:'a', إ:'a', آ:'a', ڤ:'v', پ:'p', چ:'g', گ:'g' };
const skeleton = (s) => Array.from(String(s || '')).map((ch) => AR2LAT[ch] ?? ch).join('').toLowerCase().replace(/[^a-z0-9]/g, '').replace(/[aeiouyhw]/g, '');
// Rewrite a Latin project name he typed ("Malaz") into the saved Arabic name so the engine finds it.
const fixProjectNames = (text, names) => {
  const words = String(text).split(/(\s+)/);
  return words.map((w) => {
    const sk = skeleton(w);
    if (sk.length < 3) return w;
    const hit = names.find((n) => n && !text.includes(n) && skeleton(n).startsWith(sk));
    return hit || w;
  }).join('');
};
const fold2 = (x) => String(x || '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[\u064B-\u0652\u0640]/g, '').replace(/\s+/g, ' ').toLowerCase();
const STIFF = /تناسب حضرتك|للموقع المعاينة|نتشرف|يسعدنا|فرصة ما تتعوض|لقطة|الحق /;
const SUPERLATIVES = ['أفضل', 'افضل', 'أرخص', 'ارخص', 'أقوى', 'اقوى', 'أكبر', 'اكبر', 'أجمل', 'اجمل', 'وحيد', 'مفيش زيها', 'الأول', 'الاول',
  'محدود', 'محدودة', 'آخر وحدات', 'لحق', 'فرصة', 'حصري', 'نادر', 'الكمية'];
// words that only look like names; a variant is never dropped for using them
const NOT_NAMES = new Set(['الوحدات', 'وحدات', 'الاسعار', 'الأسعار', 'سعر', 'التفاصيل', 'المتاحة', 'الاطلاق', 'الإطلاق']);
const FAKE_MEM = /افتكرتك|فاكرك|فاكر لما|آخر مرة اتكلمنا|زي ما قلت|زي ما اتفقنا/;
const NAME_AFTER = /(?:شركة|مجموعة|المطور|مطور|كمبوند|مشروع|نادي|منطقة|حي)\s+([^\s•*:،,.؟?!\n]+)/g;
// "12.50" and "12.5" are the same number; "١٢.٥" already went through west().
const normNum = (n) => { const v = Number(n); return Number.isFinite(v) ? String(v) : String(n); };
// One short Arabic line so he can fix his own input instead of guessing what the bot wants.
export function whyArabic(why = []) {
  const map = [
    [/^number not in his text: (.+)$/, (m) => `فيها رقم مش من كلامك (${m[1]})`],
    [/^name not in his text$/, () => 'فيها اسم مش من كلامك'],
    [/^superlative not in his text: (.+)$/, (m) => `فيها كلمة «${m[1]}» مش من كلامك`],
    [/^fabricated past conversation$/, () => 'بتدّعي كلام قديم بينكم'],
    [/^invented date$/, () => 'فيها تاريخ مش من كلامك'],
    [/^stiff phrase$/, () => 'فيها صياغة رسمية متقعرة'],
    [/^emoji/, () => 'الإيموجي مش في آخر سطر'],
    [/^(markup|odd asterisk|stray asterisk|no blank line before hook)$/, () => 'شكل الرسالة على واتساب مش مظبوط'],
    [/^(too long|too many bullets|length)$/, () => 'طول الرسالة أو عدد النقط مش مظبوط'],
  ];
  const out = [];
  for (const w of why) { for (const [re, f] of map) { const m = re.exec(w); if (m) { out.push(f(m)); break; } } }
  return [...new Set(out)].slice(0, 2).join('، ');
}

export function validateVariants(variants, sourceText, why = null) {
  const allowed = new Set(numTokens(sourceText).map(normNum));
  const reject = (m) => { if (why) why.push(m); return false; };
  const src = fold2(sourceText);
  const out = [];
  for (const v of variants) {
    const text = String(v?.text || '').trim();
    if (text.length < 60 || text.length > 1000) { reject('length'); continue; }
    if (/https?:\/\//i.test(text) || /^\s*[-#]/m.test(text) || /\*\*/.test(text)) { reject('markup'); continue; }
    if ((text.match(/\*/g) || []).length % 2) { reject('odd asterisk'); continue; }
    if (/\*\s|\s\*(?=\s|$)/.test(text.replace(/\*[^*\n]+\*/g, ''))) { reject('stray asterisk'); continue; }
    if (STIFF.test(text)) { reject('stiff phrase'); continue; }
    if (/(بالأمس|امبارح|أمس|النهارده)/.test(text) && !/(بالأمس|امبارح|أمس|النهارده)/.test(sourceText)) { reject('invented date'); continue; }
    if (FAKE_MEM.test(text)) { reject('fabricated past conversation'); continue; }
    const sup = SUPERLATIVES.find((w) => text.includes(w) && !src.includes(fold2(w)));
    if (sup) { reject('superlative not in his text: ' + sup); continue; }
    if (/[^\n]\n\*/.test(text)) { reject('no blank line before hook'); continue; }
    const words = text.replace(/[*•]/g, ' ').split(/\s+/).filter(Boolean).length;
    if (words > 150) { reject('too long'); continue; }
    if ((text.match(/^•/gm) || []).length > 4) { reject('too many bullets'); continue; }
    const emojis = text.match(/\p{Extended_Pictographic}/gu) || [];
    if (emojis.length > 1 || /[📱📲📊📈📉☎📞💻]/u.test(text)) { reject('emoji'); continue; }
    if (emojis.length === 1 && !/\p{Extended_Pictographic}\uFE0F?\s*(\n|$)/u.test(text)) { reject('emoji not at line end'); continue; }
    const bad = numTokens(text).map(normNum).filter((n) => !allowed.has(n));
    if (bad.length) { reject('number not in his text: ' + bad.join(',')); continue; }
    // every named thing must come from his text
    let badName = false;
    for (const m of text.matchAll(NAME_AFTER)) { const w = fold2(m[1].replace(/^ال/, '')); if (w.length > 2 && !NOT_NAMES.has(m[1]) && !src.includes(w)) badName = true; }
    for (const w of text.match(/[A-Za-z][A-Za-z&]{2,}/g) || []) if (!src.includes(w.toLowerCase())) badName = true;
    if (badName) { reject('name not in his text'); continue; }
    out.push({ ...v, text });
  }
  return out;
}

export function createBrain({ llm, store, engine, accounts, models, onError = () => {} }) {
  let st = null; // { kind: 'variants'|'need'|'name', source, project, variants, picked }
  const ask = (o) => llm.ask({ models, ...o });
  const parse = (txt) => { const m = txt.match(/\{[\s\S]*\}/); if (!m) throw new Error('no JSON'); return JSON.parse(m[0]); };
  const oneLineFail = (e) => `الـAI مردش دلوقتي (${String(e.message).includes('timeout') ? 'اتأخر' : 'مشغول'}). جرب تبعت تاني بعد دقيقة، ولو لسه مردش قولي.`;

  async function write(source, instruction = '', skipMissing = false) {
    const user = JSON.stringify({ تفاصيل_المشروع: source, تعديل_مطلوب: instruction || undefined, ملاحظة: skipMissing ? 'صاحب الشغل قال كمّل من غير التفصيلة الناقصة، ماتسألش عليها.' : undefined });
    const best = new Map(); // angle -> variant, so a dropped angle from one attempt can be filled by the next
    let repair = '';
    let lastWhy = [];
    for (let i = 0; i < 3; i++) { // first try plus at most two repairs
      let j;
      const askUser = repair ? JSON.stringify({ ...JSON.parse(user), ملاحظة_تصحيح: repair }) : user;
      try { j = parse((await ask({ system: COPY_SYSTEM, user: askUser, temperature: 0.9, effort: 'low' })).text); } catch (e) { onError(e); return [oneLineFail(e)]; }
      const miss = (Array.isArray(j.missing) ? j.missing.filter(Boolean) : []).map((x) => {
        const k = String(x).toLowerCase();
        if (/price|سعر|سعر/.test(k)) return 'السعر';
        if (/location|site|موقع|مكان|area/.test(k)) return 'الموقع';
        if (/project|name|مشروع|اسم/.test(k)) return 'اسم المشروع';
        if (/payment|سداد|تقسيط/.test(k)) return 'طريقة السداد';
        if (/date|deadline|تسليم|استلام/.test(k)) return 'ميعاد الاستلام';
        return 'تفصيلة مهمة';
      });
      if (miss.length && !skipMissing) {
        st = { kind: 'need', source, project: String(j.project || '') };
        return [`ناقصني ${[...new Set(miss)].slice(0, 2).join(' و')} عشان أكتب الرسالة. ابعتهولي، ولو مش هتحطه قول "كمّل من غيره".`];
      }
      const why = [];
      const vs = validateVariants(Array.isArray(j.variants) ? j.variants : [], source + ' ' + instruction, why);
      if (why.length) onError(new Error('variant rejected: ' + why.join(' | ')));
      lastWhy = why;
      for (const v of vs) if (!best.has(v.angle)) best.set(v.angle, v);
      const merged = ['direct', 'value', 'warm'].map((a) => best.get(a)).filter(Boolean);
      if (merged.length >= 3 || (merged.length >= 2 && i === 2)) {
        st = { kind: 'variants', source, project: String(j.project || '').slice(0, 80), variants: merged, picked: null, record: j.record || {} };
        return [`كتبتلك ${merged.length} نسخ بزوايا مختلفة. اختار واحدة (أو عدّلها بإيدك)، أو قولي «اكتب تاني».`];
      }
      repair = `النسخ اللي كتبتها اترفضت للأسباب دي: ${whyArabic(why) || 'مخالفة لقواعد الكتابة'}. اكتب تاني بنفس الحقائق اللي في كلام صاحب الشغل بالحرف، وشيل أي كلمة أو رقم أو اسم مش موجود فيه.`;
    }
    return [`مش هبعت حاجة فيها معلومة مش من كلامك. اللي وقفني: ${whyArabic(lastWhy) || 'النسخ مش مطابقة لكلامك'}. عدّل التفاصيل دي وابعتهم تاني، أو قول «كمّل من غيره».`];
  }

  async function pick(n, editedText) {
    if (!st?.variants) return ['مفيش نسخ قدامي دلوقتي. ابعتلي تفاصيل المشروع الأول.'];
    const v = st.variants[n - 1];
    const text = String(editedText || v?.text || '').trim();
    if (!text) return ['النسخة دي مش موجودة. اختار 1 أو 2 أو 3.'];
    if (text.length > 1000) return ['النص طويل أوي على واتساب. قصّره شوية (أقل من 1000 حرف).'];
    st.picked = text;
    const name = st.project || '';
    if (!name) { st.kind = 'name'; return ['تمام. اسم العرض إيه عشان أحفظه؟'];}
    return savePicked(name);
  }
  function savePicked(name) {
    const text = st.picked;
    const allowed = new Set(numTokens(st.source));
    const safe = (v) => { const x = String(v || '').slice(0, 300); return numTokens(x).every((n) => allowed.has(n)) ? x : ''; };
    const r = st.record || {};
    store.upsertProject(name, { phrasing: text, details: safe(r.details) || st.source.slice(0, 1500), price: safe(r.price), location: safe(r.location), deadline: safe(r.deadline) });
    st = null;
    return [`اتحفظ عرض «${name}» بالنص اللي اخترته. هيتبعت زي ما هو ومعاه صور العرض. عايز تبعته؟ قولي من أنهي رقم ولمين.`];
  }

  const ctxOf = () => ({ numbers: accounts().map((a) => a.name), offers: store.projects().map((p) => p.name), variantsWaiting: st?.kind === 'variants' });

  async function handle(text) {
    const t = String(text || '').trim();
    if (!t || !llm) return null;
    if (st?.kind === 'name') { const nm = t.slice(0, 60); return savePicked(nm); }
    if (st?.kind === 'variants') {
      const n = looksPick(t); if (n) return pick(n);
      if (looksMore(t)) return write(st.source, 'اكتب نسخ مختلفة تماماً عن اللي فاتت، بزوايا وافتتاحيات جديدة.');
    }
    // A message carrying phone numbers always belongs to the engine, even mid-flow.
    const { numbers } = extractPhones(t);
    if (numbers.length) { st = null; return engine.handle(fixProjectNames(t, store.projects().map((p) => p.name))); }
    if (st?.kind === 'need') {
      const skip = /(كمل|كمّل)\s*(من\s*)?غير/.test(t);
      const src = skip ? st.source : st.source + '\n' + t;
      return write(src, '', skip);
    }
    if (engine.session) return null; // a send is in progress: the engine handles answers
    if (CMD.test(t)) return null; // plain commands (السجل, الحالة, ...) go straight to the engine
    let r;
    try { r = parse((await ask({ system: ROUTER_SYSTEM, user: JSON.stringify({ message: t, ...ctxOf() }), temperature: 0, effort: 'low', timeoutMs: 30000 })).text); }
    catch (e) { onError(e); return t.length > 60 ? [oneLineFail(e)] : null; }
    if (r.action === 'write') {
      // A new brief replaces the offer on screen; only a short instruction edits it.
      const looksNew = t.length > 80 || /(\d+\s*(متر|مليون|%|فدان|غرفة|غرف)|شقق|فيلا|كمبوند)/.test(t);
      const source = st?.kind === 'variants' && !looksNew ? st.source + '\n' + t : t;
      return write(source);
    }
    if (r.action === 'ask' && r.question) return [String(r.question).slice(0, 240)];
    if (r.action === 'chat' && r.reply) return [String(r.reply).slice(0, 400)];
    return null;
  }

  return {
    handle,
    pick: (n, edited) => pick(n, edited),
    more: () => (st?.source ? write(st.source, 'اكتب نسخ مختلفة تماماً عن اللي فاتت، بزوايا وافتتاحيات جديدة.') : ['مفيش حاجة أكتبها تاني. ابعتلي التفاصيل الأول.']),
    view: () => (st?.kind === 'variants' ? { project: st.project, items: st.variants.map((v, i) => ({ n: i + 1, angle: v.angle, label: ANGLES[v.angle], text: v.text })) } : null),
    clear: () => { st = null; },
  };
}
