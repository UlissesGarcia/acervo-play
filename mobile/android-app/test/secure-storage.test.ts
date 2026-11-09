import { describe, expect, it, vi } from 'vitest';
import { createClient } from '@supabase/supabase-js';
import {
  createNativeStoreLoader, createSessionStorage, nativeSecureStorageRegistered, SecureStorageError, type StringStorage,
} from '../src/lib/secure-storage';

const never = <T>() => new Promise<T>(() => {});
const nativeHeader = [{ name: 'SecureStorage', methods: [{ name: 'internalGetItem' }, { name: 'internalSetItem' }, { name: 'internalRemoveItem' }] }];
const memoryPlugin = () => {
  const data = new Map<string, string>();
  return {
    prefix: '',
    async setKeyPrefix(prefix: string) { this.prefix = prefix; },
    async getItem(key: string) { return data.get(key) ?? null; },
    async setItem(key: string, value: string) { data.set(key, value); },
    async removeItem(key: string) { data.delete(key); },
  };
};
// Mimics Capacitor's plugin proxy: every property, including `then`, is a method that never calls back.
const capacitorLikeProxy = (target: ReturnType<typeof memoryPlugin>) => new Proxy(target, {
  get: (t, prop) => (prop === 'then' ? () => never() : Reflect.get(t, prop)),
});

describe('secure storage timeouts', () => {
  it('rejects a stalled Keystore initialization within the timeout', async () => {
    const store = createSessionStorage(true, () => never(), 20);
    await expect(store.setItem('auth', 'session')).rejects.toMatchObject({ name: 'SecureStorageError', operation: 'init', reason: 'timeout' });
  });
  it.each(['getItem', 'setItem', 'removeItem'] as const)('rejects a stalled %s within the timeout', async operation => {
    const stalled: StringStorage = { getItem: () => never(), setItem: () => never(), removeItem: () => never() };
    const store = createSessionStorage(true, async () => stalled, 20);
    const call = operation === 'setItem' ? store.setItem('auth', 'session') : store[operation]('auth');
    await expect(call).rejects.toMatchObject({ operation, reason: 'timeout' });
  });
  it('reports native errors instead of swallowing them', async () => {
    const failing: StringStorage = { getItem: async () => { throw new Error('KeyStore'); }, setItem: async () => {}, removeItem: async () => {} };
    const error = await createSessionStorage(true, async () => failing, 20).getItem('auth').catch(e => e);
    expect(error).toBeInstanceOf(SecureStorageError);
    expect(error.reason).toBe('failed');
  });
  it('retries initialization after a failure', async () => {
    const plugin = memoryPlugin();
    const load = vi.fn().mockRejectedValueOnce(new Error('first boot')).mockResolvedValue(plugin);
    const store = createSessionStorage(true, load, 20);
    await expect(store.getItem('auth')).rejects.toBeInstanceOf(SecureStorageError);
    await store.setItem('auth', 'session');
    expect(await store.getItem('auth')).toBe('session');
    expect(load).toHaveBeenCalledTimes(2);
  });
});

describe('native plugin loading', () => {
  it('requires the native SecureStorage class with get, set and remove', () => {
    expect(nativeSecureStorageRegistered(nativeHeader)).toBe(true);
    expect(nativeSecureStorageRegistered(undefined)).toBe(false);
    expect(nativeSecureStorageRegistered([{ name: 'SecureStorage', methods: [{ name: 'internalGetItem' }] }])).toBe(false);
  });
  it('fails clearly when the plugin is not registered natively', async () => {
    const importPlugin = vi.fn(async () => memoryPlugin());
    await expect(createNativeStoreLoader(() => undefined, importPlugin)()).rejects.toMatchObject({ reason: 'unavailable' });
    expect(importPlugin).not.toHaveBeenCalled();
  });
  it('does not hang when the plugin object answers `then` like a Capacitor proxy', async () => {
    const plugin = memoryPlugin();
    const load = createNativeStoreLoader(() => nativeHeader, async () => ({
      setKeyPrefix: p => plugin.setKeyPrefix(p), getItem: k => plugin.getItem(k), setItem: (k, v) => plugin.setItem(k, v), removeItem: k => plugin.removeItem(k),
    }));
    const store = createSessionStorage(true, load, 50);
    await store.setItem('auth', 'session');
    expect(await store.getItem('auth')).toBe('session');
    expect(plugin.prefix).toBe('acervo-play-reader_');
  });
  it('the adapter never exposes the proxy, so awaiting it settles', async () => {
    const proxy = capacitorLikeProxy(memoryPlugin());
    const adapter = await createNativeStoreLoader(() => nativeHeader, async () => ({
      setKeyPrefix: p => proxy.setKeyPrefix(p), getItem: k => proxy.getItem(k), setItem: (k, v) => proxy.setItem(k, v), removeItem: k => proxy.removeItem(k),
    }))();
    expect('then' in adapter).toBe(false);
  });
});

describe('sign-in with unavailable secure storage', () => {
  it('rejects sign-in with the storage error instead of waiting forever', async () => {
    const stalled: StringStorage = { getItem: async () => null, setItem: () => never(), removeItem: async () => {} };
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({
      access_token: 'a.b.c', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'r',
      user: { id: '00000000-0000-0000-0000-000000000001', aud: 'authenticated', email: 'leitor@example.com', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() },
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    const cloud = createClient('https://example.invalid', 'public-key', {
      auth: { storage: createSessionStorage(true, async () => stalled, 30), persistSession: true, autoRefreshToken: false, detectSessionInUrl: false },
      global: { fetch: fetchMock as typeof fetch },
    });
    await expect(cloud.auth.signInWithPassword({ email: 'leitor@example.com', password: 'senha-teste' }))
      .rejects.toMatchObject({ name: 'SecureStorageError', operation: 'setItem' });
    expect(fetchMock).toHaveBeenCalled();
  });
});
