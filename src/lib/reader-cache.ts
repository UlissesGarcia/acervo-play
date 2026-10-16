import type { Tables } from "@/integrations/supabase/types";

export type ReaderProgress = { page: number; audioPage: number | null; audioChunk: number; audioTime: number; updatedAt: string };
export type CachedBook = { book: Tables<"books">; pdf: Blob; userId: string; validUntil: number; progress: ReaderProgress };

function openCache(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("estante-reader", 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("books");
      request.result.createObjectStore("audio");
      request.result.createObjectStore("progress");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function read<T>(store: string, key: string): Promise<T | undefined> {
  const db = await openCache();
  try { return await new Promise<T | undefined>((resolve, reject) => {
    const request = db.transaction(store).objectStore(store).get(key);
    request.onsuccess = () => resolve(request.result as T | undefined);
    request.onerror = () => reject(request.error);
  }); } finally { db.close(); }
}

async function write(store: string, key: string, value: unknown) {
  const db = await openCache();
  try { await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(store, "readwrite");
    transaction.objectStore(store).put(value, key);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  }); } finally { db.close(); }
}

export const readerKey = (userId: string, bookId: string) => JSON.stringify([userId, bookId]);
export const readBook = (userId: string, bookId: string) => read<CachedBook>("books", readerKey(userId, bookId));
export const writeBook = (entry: CachedBook) => write("books", readerKey(entry.userId, entry.book.id), entry);
export const readProgress = (userId: string, bookId: string) => read<ReaderProgress>("progress", readerKey(userId, bookId));
export const writeProgress = (userId: string, bookId: string, progress: ReaderProgress) => write("progress", readerKey(userId, bookId), progress);
export async function audioCacheKey(userId: string, bookId: string, text: string, prefs: { voice: string; style: string; pace: string }) {
  const bytes = new TextEncoder().encode(JSON.stringify([text, prefs.voice, prefs.style, prefs.pace]));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return JSON.stringify([userId, bookId, Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, "0")).join("")]);
}
export const readAudio = (key: string) => read<Blob>("audio", key);
export const writeAudio = (key: string, audio: Blob) => write("audio", key, audio);

export async function clearBookCache(userId: string, bookId: string) {
  const db = await openCache();
  try { await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(["books", "audio", "progress"], "readwrite");
    for (const store of ["books", "progress"]) transaction.objectStore(store).delete(readerKey(userId, bookId));
    const request = transaction.objectStore("audio").openCursor();
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      const parts = JSON.parse(String(cursor.key)) as string[];
      if (parts[0] === userId && parts[1] === bookId) cursor.delete();
      cursor.continue();
    };
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
  }); } finally { db.close(); }
}