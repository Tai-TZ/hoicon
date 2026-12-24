/** Bộ nhớ của máy. `storage.hold`: giữ lại lần đọc cho tới khi promise này xong. */
export const storage = { data: new Map(), hold: null };

export function resetStorage() {
  storage.data.clear();
  storage.hold = null;
}

export const readSaved = (key) => JSON.parse(storage.data.get(key) ?? '[]');

export default {
  async getItem(key) {
    const value = storage.data.get(key) ?? null;
    if (storage.hold) await storage.hold;
    return value;
  },
  async setItem(key, value) {
    storage.data.set(key, value);
  },
  async removeItem(key) {
    storage.data.delete(key);
  },
};
