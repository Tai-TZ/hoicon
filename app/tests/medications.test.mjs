import assert from 'node:assert/strict';
import { test } from 'node:test';

import './support/setup.mjs';

const { medLine, slotsOf } = await import('@/lib/medications');

const med = (drug, member_id, times = ['07:00']) => ({ drug, dose: '1 viên', member_id, times });

test('thuốc chưa rõ của ai thì lời nhắc nói luôn, thuốc của mình thì không', () => {
  assert.equal(medLine(med('Amlodipin', 'me')), 'Amlodipin 1 viên');
  assert.equal(medLine(med('Amlodipin', null)), 'Amlodipin 1 viên (chưa rõ của ai)');
  assert.equal(medLine({ drug: 'Amlodipin', dose: '' }), 'Amlodipin'); // bản lưu cũ trên máy
});

test('gom thuốc theo giờ uống', () => {
  const slots = slotsOf([med('B', 'me', ['19:00', '07:00']), med('A', null)]);
  assert.deepEqual(slots.map((s) => [s.time, s.meds.map((m) => m.drug)]), [['07:00', ['B', 'A']], ['19:00', ['B']]]);
});
