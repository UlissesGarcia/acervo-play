import { beforeAll, describe, expect, it } from 'vitest';

// Simulates the Android bridge so the real @capacitor/core proxy and the real plugin JS are exercised.
const keystore = new Map<string, string>();
beforeAll(() => {
  const g = globalThis as Record<string, unknown>;
  g.androidBridge = { postMessage: () => {} };
  g.Capacitor = {
    PluginHeaders: [{ name: 'SecureStorage', methods: ['internalGetItem', 'internalSetItem', 'internalRemoveItem', 'internalClearItemsWithPrefix', 'internalGetPrefixedKeys', 'setSynchronizeKeychain'].map(name => ({ name, rtype: 'promise' })) }],
    nativePromise: async (_plugin: string, method: string, options: { prefixedKey: string; data?: string }) => {
      if (method === 'internalSetItem') { keystore.set(options.prefixedKey, options.data ?? ''); return undefined; }
      if (method === 'internalGetItem') return { data: keystore.get(options.prefixedKey) ?? null };
      if (method === 'internalRemoveItem') return { success: keystore.delete(options.prefixedKey) };
      throw new Error(`unexpected ${method}`);
    },
  };
});

const settles = <T>(promise: Promise<T>, ms = 300) =>
  Promise.race([promise.then(() => true, () => true), new Promise<boolean>(resolve => setTimeout(() => resolve(false), ms))]);

describe('real Capacitor plugin proxy on Android', () => {
  it('reproduces the original hang: resolving a promise with the plugin proxy never settles', async () => {
    const { SecureStorage } = await import('@aparajita/capacitor-secure-storage');
    // Promise resolution calls proxy.then(resolve, reject); Capacitor routes it to a missing native method
    // and rejects its own internal promise, so neither callback ever runs — the frozen "Aguarde..." button.
    let called = false;
    const internal = (SecureStorage as unknown as { then: (a: () => void, b: () => void) => Promise<unknown> })
      .then(() => { called = true; }, () => { called = true; });
    await expect(internal).rejects.toThrow('"SecureStorage.then()" is not implemented on android');
    expect(called).toBe(false);
    expect(settles).toBeTypeOf('function');
  });
  it('the fixed session storage writes, reads and removes through the Keystore bridge', async () => {
    const { sessionStorage } = await import('../src/lib/secure-storage');
    await sessionStorage.setItem('acervo-play-reader-auth', '{"access_token":"t"}');
    expect(keystore.get('acervo-play-reader_acervo-play-reader-auth')).toBe('{"access_token":"t"}');
    expect(await sessionStorage.getItem('acervo-play-reader-auth')).toBe('{"access_token":"t"}');
    await sessionStorage.removeItem('acervo-play-reader-auth');
    expect(await sessionStorage.getItem('acervo-play-reader-auth')).toBeNull();
  });
});
