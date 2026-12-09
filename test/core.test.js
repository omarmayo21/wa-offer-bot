import test from 'node:test';
import assert from 'node:assert/strict';
import { extractPhones, normalizePhone, clean } from '../src/text.js';
import { parseKeyed, isApprove, isCancel } from '../src/parse.js';
import { isAdminMessage } from '../src/admin.js';

test('phones: Egyptian + international + Arabic digits + two in one line', () => {
  assert.deepEqual(extractPhones('ابعت لـ01012345678 عرض').numbers, ['201012345678']);
  assert.deepEqual(extractPhones('+20 101 234 5678').numbers, ['201012345678']);
  assert.deepEqual(extractPhones(clean('٠١٠١٢٣٤٥٦٧٨')).numbers, ['201012345678']);
  assert.deepEqual(extractPhones('01012345678 01123456789').numbers, ['201012345678', '201123456789']);
  assert.deepEqual(extractPhones('+966512345678').numbers, ['966512345678']);
  assert.deepEqual(extractPhones('السعر 2500000 جنيه').numbers, []);
  assert.equal(normalizePhone('12345'), null);
  assert.equal(normalizePhone('0212345'), null);
});
test('keyed field parsing AR/EN, commas inside prices survive', () => {
  const r = parseKeyed('السعر 2,500,000 جنيه، الموقع التجمع الخامس، آخر موعد 15 يناير');
  assert.equal(r.fields.price, '2,500,000 جنيه');
  assert.equal(r.fields.location, 'التجمع الخامس');
  assert.equal(r.fields.deadline, '15 يناير');
  const e = parseKeyed('price: 3M\nlocation: New Cairo\ndeadline: Jan 20');
  assert.deepEqual(e.fields, { price: '3M', location: 'New Cairo', deadline: 'Jan 20' });
  assert.equal(parseKeyed('اسم 2: منى').fields.name2, 'منى');
});
test('approve / cancel words', () => {
  for (const w of ['تمام', 'تمام ابعت', 'ايوه', 'ok', 'Yes', 'ابعت', '👍']) assert.ok(isApprove(w), w);
  for (const w of ['لا', 'الغي', 'cancel', 'خلاص']) assert.ok(isCancel(w), w);
  assert.ok(!isApprove('تمام بس خلي السعر 3 مليون'));
});
test('admin gate: only self-chat or listed admin numbers', () => {
  const own = { id: '201000000001:12@s.whatsapp.net', lid: '999@lid' };
  const admins = ['201555555555'];
  assert.ok(isAdminMessage({ key: { remoteJid: '201000000001@s.whatsapp.net', fromMe: true } }, own, admins));
  assert.ok(isAdminMessage({ key: { remoteJid: '999@lid', fromMe: true } }, own, admins));
  assert.ok(!isAdminMessage({ key: { remoteJid: '201222222222@s.whatsapp.net', fromMe: true } }, own, admins), 'the owner chatting with a client must be ignored');
  assert.ok(!isAdminMessage({ key: { remoteJid: '201222222222@s.whatsapp.net', fromMe: false } }, own, admins), 'stranger');
  assert.ok(isAdminMessage({ key: { remoteJid: '201555555555@s.whatsapp.net', fromMe: false } }, own, admins));
  assert.ok(isAdminMessage({ key: { remoteJid: '1@lid', remoteJidAlt: '201555555555@s.whatsapp.net', fromMe: false } }, own, admins));
  assert.ok(!isAdminMessage({ key: { remoteJid: '123@g.us', participant: '201555555555@s.whatsapp.net', fromMe: false } }, own, admins), 'groups ignored');
});
