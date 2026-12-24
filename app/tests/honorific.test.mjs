import assert from 'node:assert/strict';
import { test } from 'node:test';

import './support/setup.mjs';

const { askerLabel, callbackTo, parentLabel, titlesOf } = await import('@/lib/honorific');

const person = (role, display_name, phone, order) => ({ id: display_name, role, display_name, phone, created_at: `2026-01-0${order}` });
const titles = (...members) => titlesOf({ parent_title: 'mẹ', child_title: 'con' }, members);

test('một mẹ: gọi là "mẹ", có tên riêng thì kèm tên', () => {
  const t = titles(person('parent', 'Mẹ', '0901', 1));
  assert.equal(parentLabel(t), 'mẹ');
  assert.equal(askerLabel('Mẹ', t), 'Mẹ');
  assert.deepEqual(callbackTo('Mẹ', t), { label: 'mẹ', phone: '0901' });
  assert.equal(parentLabel(titles(person('parent', 'Lan', null, 1))), 'mẹ Lan');
  assert.equal(parentLabel(titles(person('parent', 'Mẹ Lan', null, 1))), 'mẹ Lan');
});

test('nhà có cả bố và mẹ: ai hỏi thì gọi lại người đó, không gọi là "mẹ Bố"', () => {
  const t = titles(person('parent', 'Mẹ', '0901', 1), person('parent', 'Bố', '0902', 2));
  assert.equal(askerLabel('Bố', t), 'Bố');
  assert.deepEqual(callbackTo('Bố', t), { label: 'bố', phone: '0902' });
  assert.deepEqual(callbackTo('Mẹ', t), { label: 'mẹ', phone: '0901' });
  assert.deepEqual(callbackTo(null, t), { label: 'mẹ', phone: '0901' });
});

test('người hỏi chưa có số: gọi người còn lại và nói rõ là ai', () => {
  const t = titles(person('parent', 'Mẹ', '0901', 1), person('parent', 'Bố', null, 2));
  assert.deepEqual(callbackTo('Bố', t), { label: 'mẹ', phone: '0901' });
  assert.equal(callbackTo('Mẹ', titles(person('parent', 'Mẹ', null, 1))), null);
});

test('con tự thử thì hiện tên con', () => {
  const t = titles(person('parent', 'Mẹ', null, 1), person('child', 'Hùng', null, 2));
  assert.equal(askerLabel('Hùng', t), 'Hùng');
});
