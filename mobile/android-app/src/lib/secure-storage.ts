import { Capacitor } from '@capacitor/core';

export interface StringStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

// Browser verification is deliberately memory-only; never use the plugin's web fallback.
export function createSessionStorage(native: boolean, load: () => Promise<StringStorage>): StringStorage {
  const memory = new Map<string, string>();
  return {
    async getItem(key) { return native ? (await load()).getItem(key) : memory.get(key) ?? null; },
    async setItem(key, value) { if (native) await (await load()).setItem(key, value); else memory.set(key, value); },
    async removeItem(key) { if (native) await (await load()).removeItem(key); else memory.delete(key); },
  };
}

let nativeStore: Promise<StringStorage> | undefined;
async function loadNativeStore() {
  nativeStore ??= import('@aparajita/capacitor-secure-storage').then(async ({ SecureStorage }) => {
    await SecureStorage.setKeyPrefix('acervo-play-reader_');
    return SecureStorage;
  });
  return nativeStore;
}
export const sessionStorage = createSessionStorage(Capacitor.isNativePlatform(), loadNativeStore);