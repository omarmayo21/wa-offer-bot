import test from 'node:test';
import assert from 'node:assert/strict';
import { extractPhones, normalizePhone, clean } from '../src/text.js';
import { parseKeyed, isApprove, isCancel } from '../src/parse.js';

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
