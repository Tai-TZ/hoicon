import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';

import { freshImport, gate } from './support/setup.mjs';

const { storage, resetStorage, readSaved } = await import('./support/fake-storage.mjs');
const { StorageKeys } = await import('@/lib/storage-keys');

const KEY = StorageKeys.recentReplies;
const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

const openApp = () => freshImport('@/lib/recent-replies');
const reply = (id, minutesAgo = 0) => ({
  id,
  text: `tin ${id}`,
  from_name: 'Hùng',
  at: new Date(Date.now() - minutesAgo * MINUTE_MS).toISOString(),
});
const ids = (replies) => replies.map((r) => r.id);

beforeEach(resetStorage);

test('hai tin liền nhau đều giữ, mới nhất đứng đầu, không trùng', async () => {
  const app = await openApp();
  await app.saveReplies([reply(1), reply(2)]);
  await app.saveReplies([reply(2), reply(3)]);
  assert.deepEqual(ids(app.recentReplyStore.get()), [3, 2, 1]);
  assert.deepEqual(ids(readSaved(KEY)), [3, 2, 1]);
});

test('tin tới trước khi đọc xong bản lưu không xoá tin cũ', async () => {
  storage.data.set(KEY, JSON.stringify([reply(1)]));
  const { wait, open } = gate();
  storage.hold = wait;
  const app = await openApp();
  const saving = app.saveReplies([reply(2)]);
  assert.deepEqual(ids(app.recentReplyStore.get()), [2]);
  open();
  await saving;
  assert.deepEqual(ids(readSaved(KEY)), [2, 1]);
});

test('giữ 5 tin mới nhất, tin quá 6 giờ thì thôi hiện', async () => {
  const app = await openApp();
  // Tin 7 cách đây 70 phút, mỗi tin trước đó cũ thêm 70 phút.
  await app.saveReplies([1, 2, 3, 4, 5, 6, 7].map((id) => reply(id, (8 - id) * 70)));
  const replies = app.recentReplyStore.get();
  assert.deepEqual(ids(replies), [7, 6, 5, 4, 3]);
  assert.deepEqual(ids(app.stillRecent(replies, Date.now())), [7, 6, 5, 4, 3]);
  assert.deepEqual(ids(app.stillRecent(replies, Date.now() + 3 * HOUR_MS)), [7, 6]);
});

test('thẻ xem lần lượt từng tin, không lặp', async () => {
  const app = await openApp();
  app.openReplies([reply(1), reply(2)]);
  app.openReplies([reply(2), reply(3)]);
  assert.deepEqual(ids(app.openedReplyStore.get()), [1, 2, 3]);
  app.closeReply();
  assert.deepEqual(ids(app.openedReplyStore.get()), [2, 3]);
  app.clearReplies();
  assert.deepEqual(ids(app.openedReplyStore.get()), []);
});

test('rời gia đình lúc đang lưu tin: không để lại tin', async () => {
  const { wait, open } = gate();
  storage.hold = wait;
  const app = await openApp();
  const saving = app.saveReplies([reply(9)]);
  app.clearReplies();
  storage.data.clear();
  open();
  await saving;
  assert.deepEqual(readSaved(KEY), []);
});
