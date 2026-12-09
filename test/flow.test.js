import test from 'node:test';
import assert from 'node:assert/strict';
import { rig } from './helpers.js';

const png = Buffer.from('89504e470d0a1a0a', 'hex');

test('new project: asks only what is missing, previews exact Arabic draft, dry-run by default, saves project', async () => {
  const r = rig();
  assert.equal(r.store.settings.dryRun, true);
  let out = await r.say('ابعت عرض كومباوند النخيل لـ 01012345678 اسمه أحمد');
  assert.match(out, /ناقصني: السعر، الموقع، آخر موعد/);
  assert.doesNotMatch(out, /اسم العميل/);
  out = await r.say('السعر 2,500,000 جنيه، الموقع التجمع الخامس، آخر موعد 15 يناير');
  assert.match(out, /أهلاً أستاذ أحمد/);
  assert.match(out, /2,500,000 جنيه/);
  assert.match(out, /وضع التجربة شغال/);
  out = await r.say('تمام');
  assert.match(out, /اتحفظ/);
  await r.idle();
  assert.equal(r.sent.length, 0, 'dry-run must not send');
  assert.equal(r.store.recentLog().length, 1);
  assert.match(r.store.recentLog()[0], /DRY-RUN \(dry-run\) \| from: main .*\+201012345678 \(أحمد\)/s);
  const p = r.store.projects()[0];
  assert.equal(p.price, '2,500,000 جنيه');
});

test('known project: remembered details, only client name asked, then live send of exact text', async () => {
  const r = rig();
  r.store.upsertProject('كومباوند النخيل', { price: '2 مليون', location: 'التجمع', deadline: '20 يناير' });
  await r.say('اقفل وضع التجربة');
  assert.equal(r.store.settings.dryRun, false);
  let out = await r.say('ابعت كومباوند النخيل لـ 01099999999');
  assert.doesNotMatch(out, /محفوظ كده/, 'no record dump before the card');
  assert.match(out, /ناقصني: اسم العميل/);
  out = await r.say('منى');
  assert.match(out, /أهلاً أستاذ منى/);
  const draft = r.engine.session.drafts[0].text;
  await r.say('ok');
  await r.idle();
  assert.equal(r.sent.length, 1);
  assert.equal(r.sent[0].number, '201099999999');
  assert.equal(r.sent[0].text, draft, 'sent text must equal the confirmed draft');
  assert.match(r.store.recentLog()[0], /SENT/);
});

test('mentioning a project only: recap and asks for number; unknown project not invented', async () => {
  const r = rig();
  r.store.upsertProject('معرض النور', { price: '1000', location: 'القاهرة', deadline: 'الخميس' });
  let out = await r.say('معرض النور');
  assert.doesNotMatch(out, /محفوظ كده/, 'no record dump; the card carries the offer');
  assert.match(out, /رقم العميل/);
  await r.say('الغي');
  out = await r.say('مشروع مش موجود');
  assert.doesNotMatch(out, /ابعتها|queued/);
  assert.equal(r.engine.session, null);
});

test('images: stored per project via caption, auto-attached later, extra pending-images flow', async () => {
  const r = rig();
  let out = (await r.engine.handleImages([{ buffer: png, mime: 'image/png' }, { buffer: png, mime: 'image/png' }], 'كومباوند النخيل')).join('\n');
  assert.match(out, /حفظت 2 صور/);
  const out2 = (await r.engine.handleImages([{ buffer: png, mime: 'image/png' }], '')).join('\n');
  assert.match(out2, /لأنهي مشروع/);
  out = (await r.engine.handle('كومباوند النخيل')).join('\n');
  assert.match(out, /حفظت 1 صور/);
  assert.equal(r.store.projects()[0].images.length, 3);
  r.store.upsertProject('كومباوند النخيل', { price: '1', location: 'x', deadline: 'y' });
  await r.say('ابعت كومباوند النخيل لـ 01012345678 اسمه سامي');
  await r.say('تمام');
  await r.idle();
  const log = r.store.recentLog(1)[0];
  assert.match(log, /images: 3/);
});

test('multi-account: explicit pick, default rule, rotate, per-account cap and log', async () => {
  const r = rig({ env: { DAILY_CAP_SECOND: '1' } });
  await r.say('اقفل وضع التجربة');
  r.store.upsertProject('X', { price: '1', location: 'a', deadline: 'b' });
  await r.say('ابعت X لـ 01012345678 اسمه أ من رقم 2');
  let out = await r.say('تمام');
  await r.idle();
  assert.equal(r.sent[0].label, 'second');
  // second is at cap now
  out = await r.say('ابعت X لـ 01012345679 اسمه ب من second');
  out = await r.say('تمام');
  assert.match(out, /وصل للحد اليومي/);
  await r.say('الغي');
  // default rule fixed -> main
  await r.say('ابعت X لـ 01012345679 اسمه ب');
  await r.say('تمام'); await r.idle();
  assert.equal(r.sent[1].label, 'main');
  await r.say('بالتناوب');
  assert.equal(r.store.settings.accountRule.mode, 'rotate');
  assert.match(await r.say('سجل second'), /from: second/);
  assert.doesNotMatch(await r.say('log main'), /from: second/);
  assert.match(await r.say('الارقام'), /main.*second/s);
});

test('safety: >max numbers refused, unnamed numbers never sent, stranger text without number does nothing', async () => {
  const r = rig({ env: { MAX_PER_REQUEST: '2' } });
  await r.say('اقفل وضع التجربة');
  const out = await r.say('ابعت X لـ 01012345671 و 01012345672 و 01012345673');
  assert.match(out, /أقصى/);
  await r.say('ابعت عرض X');
  const o2 = await r.say('أحمد');
  assert.equal(r.sent.length, 0);
  assert.equal(r.engine.session.recipients.length, 0, 'no recipient invented');
  await r.say('الغي');
});

test('daily cap enforced at send time (live) and queue stop', async () => {
  const r = rig({ env: { DAILY_CAP: '1' } });
  await r.say('اقفل وضع التجربة');
  r.store.upsertProject('P', { price: '1', location: 'a', deadline: 'b' });
  await r.say('ابعت P لـ 01012345671 اسمه أ');
  await r.say('تمام'); await r.idle();
  const out = await r.say('ابعت P لـ 01012345672 اسمه ب');
  assert.match(out + await r.say('تمام'), /وصل للحد اليومي/);
  assert.equal(r.sent.length, 1);
});

test('English commands work, edit loop re-drafts, pinned wording used verbatim', async () => {
  const r = rig();
  let out = await r.say('send project Palm to 01012345678 name Sara');
  assert.match(out, /I still need/);
  out = await r.say('price: 3M\nlocation: October\ndeadline: Jan 20');
  assert.match(out, /Dear|أهلاً أستاذ Sara/);
  out = await r.say('price 3.5M');
  assert.match(out, /3\.5M/);
  await r.say('cancel');
  await r.say('save project Palm: price 3.5M, location October, deadline Jan 20');
  await r.say('pin wording Palm: يا {name}، عرض بالم النهاردة ب {price} في {location} لحد {deadline}');
  out = await r.say('send project Palm to 01012345678 name Sara');
  assert.match(out, /يا Sara، عرض بالم النهاردة ب 3\.5M في October لحد Jan 20/);
});

test('bulk: "from B&B send the offer to N numbers" resolves the number by its name, no names asked, one shared text, card, caps respected', async () => {
  const r = rig({ accountsInfo: [{ label: 'main', name: 'My Business', status: 'connected', number: '201000000001' }, { label: 'bb', name: 'B&B', status: 'connected', number: '201000000002' }] });
  r.store.upsertProject('Murooj', { price: '2M', location: 'Cairo', deadline: '1 Jan', phrasing: 'أهلاً، عرض {project} متاح. السعر {price} في {location}.' });
  const nums = Array.from({ length: 12 }, (_, i) => '010123456' + String(10 + i)).join(' ');
  const out = await r.say(`from B&B send the Murooj offer to these numbers: ${nums}`);
  assert.doesNotMatch(out, /name|اسم العميل/i);
  const card = r.engine.card();
  assert.equal(card.account, 'B&B');
  assert.equal(card.recipients, 12);
  assert.equal(card.offer, 'Murooj');
  assert.match(card.firstLine, /عرض Murooj/);
  assert.equal(card.dryRun, true);
  await r.engine.confirm();
  await r.idle();
  assert.equal(r.store.recentLog(50).length, 12);
  assert.ok(r.store.recentLog(50).every((l) => /from: bb/.test(l)));
});

test('single client from the main line by its name; live send; cap stops the rest', async () => {
  const r = rig({ env: { DAILY_CAP: '2' }, accountsInfo: [{ label: 'main', name: 'My Business', status: 'connected', number: '201000000001' }, { label: 'bb', name: 'B&B', status: 'connected', number: '201000000002' }] });
  r.store.upsertProject('Murooj', { price: '2M', location: 'Cairo', deadline: '1 Jan', phrasing: 'hello {name}, {project}' });
  r.store.setSettings({ dryRun: false });
  await r.say('from My Business send the Murooj offer to 01012345678 name Sara');
  assert.equal(r.engine.card().account, 'My Business');
  await r.engine.confirm(); await r.idle();
  assert.equal(r.sent.length, 1);
  assert.equal(r.sent[0].label, 'main');
  assert.equal(r.sent[0].text, 'hello Sara, Murooj');
  const nums = '01012345671 01012345672 01012345673 01012345674';
  await r.say(`from B&B send the Murooj offer to ${nums}`);
  assert.ok(r.engine.card().errors.length, 'cap of 2 blocks 4 recipients and the card says so');
});
