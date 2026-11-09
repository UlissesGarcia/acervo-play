import { describe, expect, it, vi } from 'vitest';
import { createSessionStorage } from '../src/lib/secure-storage';
import { flushProgress, newerProgress, offlineValidUntil, progressKey, queueProgress, type ProgressSnapshot } from '../src/lib/sync';
import { androidBackAction } from '../src/lib/navigation';

const row = (user = 'reader-1', page = 4): ProgressSnapshot => ({ user_id: user, book_id: 'book-1', page, total_pages: 100, updated_at: '2026-11-09T02:00:00Z' });
const memory = () => createSessionStorage(false, async () => { throw new Error('Native plugin must not load on web'); });
describe('native session storage', () => {
  it('persists sessions exclusively through the native encrypted adapter', async () => {
    const store = memory(); const load = vi.fn(async () => store);
    const native = createSessionStorage(true, load);
    await native.setItem('auth', 'fixture-session');
    expect(await createSessionStorage(true, load).getItem('auth')).toBe('fixture-session');
    await native.removeItem('auth'); expect(await native.getItem('auth')).toBeNull();
    expect(load).toHaveBeenCalled();
  });
  it('does not persist browser sessions across instances', async () => {
    const first = memory(); await first.setItem('auth', 'fixture-session');
    expect(await memory().getItem('auth')).toBeNull();
  });
  it('fails closed when native storage fails without plaintext fallback', async () => {
    const store = createSessionStorage(true, async () => { throw new Error('Keystore unavailable'); });
    const error = await store.setItem('auth', 'fixture-session').catch(e => e);
    expect(error.name).toBe('SecureStorageError');
    expect((error.cause as Error).message).toBe('Keystore unavailable');
    expect(await store.getItem('auth').catch(() => 'rejected')).toBe('rejected');
  });
});
describe('reading synchronization', () => {
  it('keeps only the latest page snapshot per book', async () => {
    const store = memory(); await queueProgress(store, row()); await queueProgress(store, row('reader-1', 9));
    expect(JSON.parse(await store.getItem(progressKey('reader-1')) ?? '[]')).toEqual([row('reader-1', 9)]);
  });
  it('does not send another profile snapshots', async () => {
    const store = memory(); await queueProgress(store, row('family-1'));
    const send = vi.fn(); await flushProgress(store, 'reader-1', send); expect(send).not.toHaveBeenCalled();
  });
  it('retains a snapshot if upload fails', async () => {
    const store = memory(); await queueProgress(store, row());
    await expect(flushProgress(store, 'reader-1', async () => { throw new Error('offline'); })).rejects.toThrow();
    expect(JSON.parse(await store.getItem(progressKey('reader-1')) ?? '[]')).toEqual([row()]);
  });
  it('removes acknowledged snapshots', async () => {
    const store = memory(); await queueProgress(store, row()); const send = vi.fn(async () => {});
    await flushProgress(store, 'reader-1', send); expect(send).toHaveBeenCalledWith(row());
    expect(JSON.parse(await store.getItem(progressKey('reader-1')) ?? '[]')).toEqual([]);
  });
  it('does not overwrite more recent web progress', () => {
    expect(newerProgress(row(), { updated_at: '2026-11-09T03:00:00Z' })).toBe(false);
    expect(newerProgress(row(), { updated_at: '2026-11-09T01:00:00Z' })).toBe(true);
  });
});
describe('offline authorization preparation', () => {
  it('limits offline entitlement to seven days', () => { expect(offlineValidUntil(0, 20 * 86400000)).toBe(7 * 86400000); });
  it('never exceeds verified subscription expiry', () => { expect(offlineValidUntil(0, 2 * 86400000)).toBe(2 * 86400000); });
  it('denies unknown family owner expiry', () => { expect(offlineValidUntil(100, null)).toBe(0); });
});
describe('Android back', () => {
  it('returns from book to library', () => expect(androidBackAction('/livro/book-1', false)).toBe('library'));
  it('does not return from library to login history', () => expect(androidBackAction('/biblioteca', false)).toBe('exit'));
  it('exits at login', () => expect(androidBackAction('/', false)).toBe('exit'));
  it('closes fullscreen before leaving the book', () => expect(androidBackAction('/livro/book-1', true)).toBe('close-overlay'));
});