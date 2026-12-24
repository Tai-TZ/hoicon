import assert from 'node:assert/strict';
import { test } from 'node:test';

import './support/setup.mjs';

const { askerLabel, callbackTo, parentLabel, suggestTitle, titlesAbout, titlesOf, whichParent } = await import('@/lib/honorific');

const person = (role, display_name, phone, order, title = null) => ({
  id: `id-${display_name}`,
  role,
  display_name,
  title,
  phone,
  created_at: `2026-01-0${order}`,
});
const titles = (...members) => titlesOf({ parent_title: 'mẹ', child_title: 'con' }, members);

test('một mẹ: gọi là "mẹ", có tên riêng thì kèm tên', () => {
  const t = titles(person('parent', 'Mẹ', '0901', 1));
  assert.equal(parentLabel(t), null);
  assert.equal(askerLabel('Mẹ', t), 'Mẹ');
  assert.deepEqual(callbackTo('Mẹ', t), { label: 'mẹ', phone: '0901' });
  assert.equal(parentLabel(titles(person('parent', 'Lan', null, 1))), 'mẹ Lan');
  assert.equal(parentLabel(titles(person('parent', 'Mẹ Lan', null, 1))), 'mẹ Lan');
});

test('nhà có cả bố và mẹ: ai hỏi thì gọi lại người đó, không gọi là "mẹ Bố"', () => {
  const t = titles(person('parent', 'Mẹ', '0901', 1), person('parent', 'Bố', '0902', 2, 'bố'));
  assert.equal(askerLabel('Bố', t), 'Bố');
  assert.deepEqual(callbackTo('Bố', t), { label: 'bố', phone: '0902' });
  assert.deepEqual(callbackTo('Mẹ', t), { label: 'mẹ', phone: '0901' });
  assert.deepEqual(callbackTo(null, t), { label: 'mẹ', phone: '0901' });
});

test('người hỏi chưa có số: gọi người còn lại và nói rõ là ai', () => {
  const t = titles(person('parent', 'Mẹ', '0901', 1), person('parent', 'Bố', null, 2, 'bố'));
  assert.deepEqual(callbackTo('Bố', t), { label: 'mẹ', phone: '0901' });
  assert.equal(callbackTo('Mẹ', titles(person('parent', 'Mẹ', null, 1))), null);
});

test('con tự thử thì hiện tên con', () => {
  const t = titles(person('parent', 'Mẹ', null, 1), person('child', 'Hùng', null, 2));
  assert.equal(askerLabel('Hùng', t), 'Hùng');
});

test('máy của ai gọi đúng người đó, chuyện chung thì gọi "bố mẹ"', () => {
  const family = { parent_title: 'mẹ', child_title: 'con' };
  const [lan, tu, hung] = [person('parent', 'Lan', null, 1), person('parent', 'Tư', null, 2, 'bố'), person('child', 'Hùng', null, 3)];
  const members = [lan, tu, hung];
  assert.equal(titlesOf(family, members, tu).Parent, 'Bố');
  assert.equal(titlesOf(family, members, lan).parent, 'mẹ');
  assert.equal(titlesOf(family, members, hung).parent, 'bố mẹ');
  assert.equal(parentLabel(titlesOf(family, members, hung)), null);
  assert.equal(titlesOf(null, [], null).parent, 'mẹ');
  const pair = (a, b) => titles(person('parent', 'A', null, 1, a), person('parent', 'B', null, 2, b)).parent;
  assert.deepEqual([pair('bà', 'ông'), pair('mẹ', 'mẹ'), pair('mẹ', 'bà')], ['ông bà', 'mẹ', 'mẹ và bà']);
});

test('nói về một người: theo mã hoặc theo tên, không rõ ai thì gọi chung', () => {
  const t = titles(person('parent', 'Lan', null, 1), person('parent', 'Tư', null, 2, 'bố'));
  assert.equal(titlesAbout(t, 'Tư').parent, 'bố');
  assert.equal(titlesAbout(t, 'id-Lan').Parent, 'Mẹ');
  assert.equal(titlesAbout(t, 'Hùng').parent, 'bố mẹ');
  assert.equal(titlesAbout(t, null), t);
  assert.equal(askerLabel('Tư', t), 'Bố Tư');
  assert.equal(whichParent(t, 'id-Tư'), 'bố Tư');
  assert.equal(whichParent(t, null), 'bố mẹ'); // chưa rõ ai thì không lấy đại một người
  assert.equal(whichParent(titles(person('parent', 'Lan', null, 1)), 'id-Lan'), 'mẹ');
});

test('thêm người bố mẹ: đoán cách gọi từ tên, rồi tới người còn thiếu', () => {
  const t = titles(person('parent', 'Lan', null, 1));
  assert.equal(suggestTitle('Ông Tư', t), 'ông');
  assert.equal(suggestTitle('Tư', t), 'bố');
  assert.equal(suggestTitle('', titles()), 'mẹ');
});
