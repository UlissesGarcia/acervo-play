import type { StringStorage } from './secure-storage';

export interface ProgressSnapshot { user_id: string; book_id: string; page: number; total_pages: number; updated_at: string; audio_page?: number | null; audio_chunk?: number | null }
export const progressKey = (userId: string) => `progress-queue:${userId}`;
export function newerProgress(local: ProgressSnapshot, remote: { updated_at: string } | null) {
  return !remote || Date.parse(local.updated_at) > Date.parse(remote.updated_at);
}
export async function queueProgress(storage: StringStorage, row: ProgressSnapshot) {
  const rows: ProgressSnapshot[] = JSON.parse(await storage.getItem(progressKey(row.user_id)) ?? '[]');
  const filtered = rows.filter(item => item.user_id === row.user_id && item.book_id !== row.book_id);
  // A page-only save must not drop a queued audio position for the same book.
  const previous = rows.find(item => item.user_id === row.user_id && item.book_id === row.book_id);
  const merged = row.audio_page === undefined && previous?.audio_page !== undefined
    ? { ...row, audio_page: previous.audio_page, audio_chunk: previous.audio_chunk ?? 0 }
    : row;
  await storage.setItem(progressKey(row.user_id), JSON.stringify([...filtered, merged]));
}
export async function flushProgress(storage: StringStorage, userId: string, send: (row: ProgressSnapshot) => Promise<void>) {
  const key = progressKey(userId);
  const rows: ProgressSnapshot[] = JSON.parse(await storage.getItem(key) ?? '[]');
  for (const row of rows) {
    if (row.user_id !== userId) continue;
    await send(row);
    const current: ProgressSnapshot[] = JSON.parse(await storage.getItem(key) ?? '[]');
    await storage.setItem(key, JSON.stringify(current.filter(item => item.book_id !== row.book_id || item.updated_at !== row.updated_at)));
  }
}

export function offlineValidUntil(validatedAt: number, expiresAt: number | null) {
  // Unknown owner expiry never creates a download entitlement.
  return expiresAt === null ? 0 : Math.min(validatedAt + 7 * 86400000, expiresAt);
}