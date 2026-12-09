import test from 'node:test';
import assert from 'node:assert/strict';
import { rig } from './helpers.js';
import { createLLM } from '../src/llm.js';
import { validateDraft } from '../src/writer.js';

// Fake LLM: records prompts, answers by role of the system prompt.
function fakeLLM({ interpretReply, writeReplies }) {
  const calls = [];
  return {
    calls,
    json: async (sys, user) => { calls.push({ kind: 'json', user }); return typeof interpretReply === 'function' ? interpretReply(JSON.parse(user)) : interpretReply; },
    text: async (sys, user) => { calls.push({ kind: 'text', user }); return writeReplies.shift(); },
  };
}

test('LLM interpret sees masked numbers only; engine still uses the regex number', async () => {
  const llm = fakeLLM({
    interpretReply: (u) => ({ intent: 'send', project: 'كومباوند النخيل', fields: { price: '2 مليون' }, names: { 1: 'أحمد' }, account: '' }),
    writeReplies: ['أهلاً أستاذ أحمد، عندنا عرض كومباوند النخيل بسعر 2 مليون في التجمع لحد 15 يناير. لو حابب نحدد معاد قولي.'],
  });
  const r = rig({ llm });
  r.store.upsertProject('كومباوند النخيل', { location: 'التجمع', deadline: '15 يناير' });
  const out = await r.say('يا باشا عايز أبعت النخيل لواحد رقمه 01012345678 اسمه أحمد وخلي السعر ٢ مليون');
  assert.ok(!llm.calls[0].user.includes('01012345678'), 'phone must not reach the LLM');
  assert.match(llm.calls[0].user, /<num1>/);
  assert.match(out, /عندنا عرض كومباوند النخيل بسعر 2 مليون/);
  assert.equal(r.engine.session.drafts[0].number, '201012345678');
  assert.equal(r.engine.session.drafts[0].how, 'ai');
  assert.ok(!llm.calls.find((c) => c.kind === 'text').user.includes('201012345678'), 'writer prompt has no phone number');
});

test('AI draft that invents a number or drops the price is rejected -> template fallback', async () => {
  const bad = 'أهلاً أستاذ منى، عرض خاص بخصم 20% النهاردة بس في التجمع الخامس لحد الخميس.';
  const llm = fakeLLM({ interpretReply: { intent: 'send', project: 'P', fields: {}, names: { 1: 'منى' } }, writeReplies: [bad, bad] });
  const r = rig({ llm });
  r.store.upsertProject('P', { price: '1,000,000', location: 'التجمع الخامس', deadline: 'الخميس' });
  await r.say('ابعت P لـ 01012345678 منى');
  assert.equal(r.engine.session.drafts[0].how, 'template');
  assert.match(r.engine.session.drafts[0].text, /1,000,000/);
});

test('validateDraft', () => {
  const v = { name: 'منى', project: 'P', price: '1,000', location: 'التجمع', deadline: '15 يناير', details: '' };
  assert.ok(validateDraft('أهلاً أستاذ منى، عندنا عرض P بسعر 1,000 في التجمع لحد 15 يناير، قولي لو مهتم.', v));
  assert.ok(!validateDraft('أهلاً أستاذ منى، P بسعر 1,000 في التجمع لحد 15 يناير و 3 سنين تقسيط.', v));
  assert.ok(!validateDraft('أهلاً منى عرض P في التجمع لحد 15 يناير http://x.co', v));
});

test('LLM down -> rules fallback keeps working', async () => {
  const llm = { json: async () => { throw new Error('boom'); }, text: async () => { throw new Error('boom'); } };
  const errs = [];
  const r = rig({ llm });
  const out = await r.say('ابعت عرض X لـ 01012345678 اسمه سامي');
  assert.match(out, /ناقصني/);
});

test('AI rewrite on draft, approve sends exactly the rewritten draft', async () => {
  const first = 'أهلاً أستاذ سامي، عندنا عرض X بسعر 1 في a لحد b. تحب نتكلم؟';
  const second = 'أهلاً أستاذ سامي، عرض X بسعر 1 في a لحد b.';
  const llm = fakeLLM({ interpretReply: (u) => u.message.includes('أقصر') ? { intent: 'rewrite', instruction: 'shorter' } : u.message.includes('تمام') ? { intent: 'approve' } : { intent: 'send', project: 'X', names: { 1: 'سامي' } }, writeReplies: [first, second] });
  const r = rig({ llm });
  r.store.setSettings({ dryRun: false });
  r.store.upsertProject('X', { price: '1', location: 'a', deadline: 'b' });
  await r.say('ابعت X لـ 01012345678 سامي');
  const out = await r.say('خليها أقصر');
  assert.match(out, /عرض X بسعر 1 في a لحد b\.\n/);
  await r.say('تمام'); await r.idle();
  assert.equal(r.sent[0].text, second);
});

test('llm client: parses json from fenced reply and surfaces HTTP errors', async () => {
  const prov = { name: 'x', apiKey: 'k', baseUrl: 'http://x', models: ['m'] };
  const ok = createLLM({ providers: [prov], timeoutMs: 1000 }, async () => ({ ok: true, status: 200, json: async () => ({ choices: [{ message: { content: '```json\n{"a":1}\n```' } }] }) }));
  assert.deepEqual(await ok.json('s', 'u'), { a: 1 });
  const bad = createLLM({ providers: [prov], timeoutMs: 1000 }, async () => ({ ok: false, status: 401, json: async () => ({}) }));
  await assert.rejects(() => bad.text('s', 'u'), /401/);
  assert.equal(createLLM({ providers: [{ ...prov, apiKey: '' }] }), null);
});

test('config: GEMINI_API_KEY selects Gemini default; breaker skips AI after failure and sends still draft by template', async () => {
  const { loadConfig } = await import('../src/config.js');
  const c = loadConfig({ GEMINI_API_KEY: 'g', DATA_DIR: '/tmp/x' });
  assert.equal(c.llm.provider, 'gemini');
  assert.match(c.llm.providers[0].baseUrl, /generativelanguage\.googleapis\.com\/v1beta\/openai$/);
  const g = loadConfig({ GROQ_API_KEY: 'q', GEMINI_API_KEY: 'g', DATA_DIR: '/tmp/x' });
  assert.equal(g.llm.provider, 'groq', 'Groq goes first when its key is set');
  assert.equal(g.llm.providers[1].name, 'gemini');
  let calls = 0; let t = 1000;
  const llm = createLLM({ providers: [{ name: 'x', apiKey: 'g', baseUrl: 'http://x', models: ['m'] }], timeoutMs: 1000 }, async () => { calls++; return { ok: false, status: 429, json: async () => ({}) }; }, () => t, async () => {});
  await assert.rejects(() => llm.text('s', 'u'), /429/);
  const before = calls;
  await assert.rejects(() => llm.text('s', 'u'), /skipped/);
  assert.equal(calls, before, 'no network call while breaker is open');
  const r = rig({ llm });
  r.store.upsertProject('P', { price: '1', location: 'a', deadline: 'b' });
  await r.say('ابعت P لـ 01012345678 اسمه سامي');
  assert.equal(r.engine.session.drafts[0].how, 'template');
});
