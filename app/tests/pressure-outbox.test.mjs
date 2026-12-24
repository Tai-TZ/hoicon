import assert from 'node:assert/strict';
import { beforeEach, mock, test } from 'node:test';

import { freshImport, gate, settle } from './support/setup.mjs';

const { storage, resetStorage, readSaved } = await import('./support/fake-storage.mjs');
const { server, resetServer } = await import('./support/fake-api.mjs');
const { bloodPressureStore } = await import('@/lib/blood-pressure');
const { StorageKeys } = await import('@/lib/storage-keys');

const KEY = StorageKeys.pressureOutbox;
const READING = { systolic: 190, diastolic: 110, pulse: 80 };
const DAY_MS = 24 * 3600 * 1000;

const openApp = () => freshImport('@/lib/pressure-outbox');
const saved = () => readSaved(KEY);
const waiting = (requestId, change = {}) => ({
  requestId,
  reading: READING,
  takenAt: Date.now(),
  entryId: null,
  symptoms: false,
  failed: false,
  ...change,
});
const saveBefore = (...items) => storage.data.set(KEY, JSON.stringify(items));
const ids = (items) => items.map((item) => item.requestId);

beforeEach(() => {
  bloodPressureStore.set([]);
  resetStorage();
  resetServer();
});

test('mất mạng, đóng app, mở lại có mạng: gửi đúng một lần và báo dấu hiệu cho con', async () => {
  server.addError = 'network';
  const before = await openApp();
  await before.queueReading('r1', READING);
  await before.queueSymptoms('r1', READING);
  assert.equal(saved().length, 1);
  assert.equal(saved()[0].symptoms, true);
  before.clearPressureOutbox(); // dừng hẹn giờ của "app cũ"; bản lưu trên máy vẫn còn
  assert.equal(saved().length, 1);

  server.addError = null;
  const after = await openApp();
  await after.flushPressureOutbox();
  assert.deepEqual(ids(server.added), ['r1']);
  assert.deepEqual(server.reported, ['entry-1']);
  assert.equal(saved().length, 0);
  assert.equal(after.pressureOutbox.get().length, 0);
});

test('app vẫn mở: có mạng lại thì tự gửi', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  server.addError = 'network';
  const app = await openApp();
  await app.queueReading('r1', READING);
  assert.equal(app.pressureOutbox.get()[0].failed, true);

  server.addError = null;
  t.mock.timers.tick(5000);
  await settle();
  assert.deepEqual(ids(server.added), ['r1']);
  assert.equal(app.pressureOutbox.get().length, 0);
});

test('bấm "Có dấu hiệu" trong lúc số đang gửi: vẫn báo con', async () => {
  const { wait, open } = gate();
  server.hold = wait;
  const app = await openApp();
  const reading = app.queueReading('r1', READING);
  await settle();
  const symptoms = app.queueSymptoms('r1', READING);
  await settle();
  open();
  await Promise.all([reading, symptoms]);
  assert.deepEqual(server.reported, ['entry-1']);
  assert.equal(saved().length, 0);
});

test('bấm "Có dấu hiệu" sau khi số đã gửi: không ghi thêm lần đo', async () => {
  const app = await openApp();
  await app.queueReading('r1', READING);
  await app.queueSymptoms('r1', READING);
  assert.equal(server.entries.size, 1);
  assert.deepEqual(server.reported, ['entry-1']);
});

test('số mới không đè số còn chờ từ lần trước, và giữ đúng giờ đo', async () => {
  mock.timers.enable({ apis: ['Date'], now: Date.now() });
  try {
    saveBefore(waiting('old', { takenAt: Date.now() - 60_000, symptoms: true, failed: true }));
    const app = await openApp();
    await app.queueReading('new', READING);
    assert.deepEqual(server.added, [
      { requestId: 'old', secondsAgo: 60 },
      { requestId: 'new', secondsAgo: 0 },
    ]);
    assert.equal(server.reported.length, 1);
  } finally {
    mock.timers.reset();
  }
});

test('một số bị máy chủ từ chối không chặn số sau', async () => {
  server.symptomsError = 'invalid';
  saveBefore(waiting('a', { entryId: 'x', symptoms: true }));
  const app = await openApp();
  await app.queueReading('b', READING);
  assert.deepEqual(ids(server.added), ['b']);
  assert.deepEqual(ids(saved()), ['a']);
  app.clearPressureOutbox();
});

test('bỏ số quá 30 ngày và lần đo con đã xoá', async () => {
  server.symptomsError = 'not_found';
  saveBefore(
    waiting('old', { takenAt: Date.now() - 31 * DAY_MS, symptoms: true }),
    waiting('deleted', { entryId: 'x', symptoms: true }),
  );
  const app = await openApp();
  await app.flushPressureOutbox();
  assert.equal(server.added.length, 0);
  assert.equal(saved().length, 0);
});

test('rời gia đình lúc đang gửi: không ghi lại gì của gia đình cũ', async () => {
  const { wait, open } = gate();
  server.hold = wait;
  const app = await openApp();
  const sending = app.queueReading('r1', READING);
  await settle();
  app.clearPressureOutbox();
  storage.data.clear();
  open();
  await sending;
  assert.equal(storage.data.size, 0);
  assert.equal(bloodPressureStore.get().length, 0);
});

test('bản lưu bị hỏng không làm mất số mới', async () => {
  storage.data.set(KEY, '{hỏng');
  const app = await openApp();
  await app.queueReading('r1', READING);
  assert.deepEqual(ids(server.added), ['r1']);
});
