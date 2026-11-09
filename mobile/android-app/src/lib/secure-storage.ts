import { Capacitor } from '@capacitor/core';

export interface StringStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

export type StorageOperation = 'init' | 'getItem' | 'setItem' | 'removeItem';

export const SECURE_STORAGE_TIMEOUT_MS = 5000;
export const SECURE_STORAGE_PLUGIN = 'SecureStorage';
export const SECURE_STORAGE_PREFIX = 'acervo-play-reader_';
// Native methods @aparajita/capacitor-secure-storage 8.x calls for getItem/setItem/removeItem.
export const REQUIRED_NATIVE_METHODS = ['internalGetItem', 'internalSetItem', 'internalRemoveItem'] as const;

/** Raised to the auth flow whenever the Keystore cannot complete; never replaced by a plaintext fallback. */
export class SecureStorageError extends Error {
  readonly operation: StorageOperation;
  readonly reason: 'timeout' | 'unavailable' | 'failed';
  constructor(operation: StorageOperation, reason: 'timeout' | 'unavailable' | 'failed', cause?: unknown) {
    super(reason === 'timeout'
      ? 'O armazenamento seguro do aparelho não respondeu. Tente novamente.'
      : reason === 'unavailable'
        ? 'O armazenamento seguro do aparelho não está disponível neste aplicativo. Atualize o app e tente novamente.'
        : 'Não foi possível acessar o armazenamento seguro do aparelho. Tente novamente.', { cause });
    this.name = 'SecureStorageError';
    this.operation = operation;
    this.reason = reason;
  }
}

export function withTimeout<T>(task: () => Promise<T>, ms: number, operation: StorageOperation): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new SecureStorageError(operation, 'timeout')), ms);
    Promise.resolve().then(task).then(
      value => { clearTimeout(timer); resolve(value); },
      error => {
        clearTimeout(timer);
        reject(error instanceof SecureStorageError ? error : new SecureStorageError(operation, 'failed', error));
      },
    );
  });
}

// Browser verification is deliberately memory-only; never use the plugin's web fallback.
export function createSessionStorage(native: boolean, load: () => Promise<StringStorage>, timeoutMs = SECURE_STORAGE_TIMEOUT_MS): StringStorage {
  const memory = new Map<string, string>();
  let ready: Promise<StringStorage> | undefined;
  const store = () => {
    // A failed or stalled initialization is not cached, so the next login attempt retries the Keystore.
    ready ??= withTimeout(load, timeoutMs, 'init').catch(error => { ready = undefined; throw error; });
    return ready;
  };
  const run = <T>(operation: StorageOperation, task: (s: StringStorage) => Promise<T>) =>
    store().then(s => withTimeout(() => task(s), timeoutMs, operation));
  return {
    async getItem(key) { return native ? run('getItem', s => s.getItem(key)) : memory.get(key) ?? null; },
    async setItem(key, value) { if (native) await run('setItem', s => s.setItem(key, value)); else memory.set(key, value); },
    async removeItem(key) { if (native) await run('removeItem', s => s.removeItem(key)); else memory.delete(key); },
  };
}

interface PluginHeader { name: string; methods: ReadonlyArray<{ name: string }> }
export function nativeSecureStorageRegistered(headers: ReadonlyArray<PluginHeader> | undefined) {
  const header = headers?.find(h => h.name === SECURE_STORAGE_PLUGIN);
  return !!header && REQUIRED_NATIVE_METHODS.every(method => header.methods.some(m => m.name === method));
}

interface SecureStoragePlugin extends StringStorage { setKeyPrefix(prefix: string): Promise<void> }
export function createNativeStoreLoader(
  headers: () => ReadonlyArray<PluginHeader> | undefined,
  importPlugin: () => Promise<SecureStoragePlugin>,
) {
  return async (): Promise<StringStorage> => {
    // Without the native class (missing `cap sync`), the plugin's JS shim recurses into itself and never settles.
    if (!nativeSecureStorageRegistered(headers())) throw new SecureStorageError('init', 'unavailable');
    const plugin = await importPlugin();
    await plugin.setKeyPrefix(SECURE_STORAGE_PREFIX);
    // Return a plain adapter, never the Capacitor proxy: the proxy answers every property, including `then`,
    // so resolving a promise with it calls a non-existent native "then" and the promise never settles.
    return {
      getItem: key => plugin.getItem(key),
      setItem: (key, value) => plugin.setItem(key, value),
      removeItem: key => plugin.removeItem(key),
    };
  };
}

const loadNativeStore = createNativeStoreLoader(
  () => (Capacitor as unknown as { PluginHeaders?: ReadonlyArray<PluginHeader> }).PluginHeaders,
  async () => {
    const { SecureStorage } = await import('@aparajita/capacitor-secure-storage');
    // Wrapped in an object literal so this async function also never resolves with the proxy itself.
    return {
      setKeyPrefix: prefix => SecureStorage.setKeyPrefix(prefix),
      getItem: key => SecureStorage.getItem(key),
      setItem: (key, value) => SecureStorage.setItem(key, value),
      removeItem: key => SecureStorage.removeItem(key),
    };
  },
);
export const sessionStorage = createSessionStorage(Capacitor.isNativePlatform(), loadNativeStore);
