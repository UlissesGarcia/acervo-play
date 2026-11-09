import { createClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import config from './cloud-public.json';
import type { VerifiedReaderAccess } from './access';
import { sessionStorage } from './secure-storage';
import { flushProgress, newerProgress, queueProgress, type ProgressSnapshot } from './sync';

// Same identity provider and RLS as the website. Native tokens use Android Keystore.
let instance: ReturnType<typeof createClient<Database>> | undefined;
export function readerCloud() {
  if (!instance) {
    instance = createClient<Database>(config.url, config.publishableKey, {
      auth: { storage: sessionStorage, storageKey: 'acervo-play-reader-auth', persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
      global: { fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        if (headers.get('Authorization') === `Bearer ${config.publishableKey}`) headers.delete('Authorization');
        headers.set('apikey', config.publishableKey);
        return fetch(input, { ...init, headers });
      } },
    });
  }
  return instance;
}

export async function verifiedAccess(): Promise<VerifiedReaderAccess> {
  const cloud = readerCloud();
  const { data, error } = await cloud.auth.getUser();
  if (error || !data.user) throw new Error('Entre novamente para acessar.');
  const userId = data.user.id;
  const [profile, access] = await Promise.all([
    cloud.from('profiles').select('id,name,owner_id').eq('id', userId).maybeSingle(),
    cloud.rpc('has_access', { _uid: userId }),
  ]);
  if (profile.error || access.error || !profile.data) throw new Error('Não foi possível validar o acesso.');
  return { userId, name: profile.data.name, ownerId: profile.data.owner_id, allowed: access.data === true };
}

export async function authorizedLibrary() {
  const access = await verifiedAccess();
  if (!access.allowed) throw new Error('Acesso indisponível.');
  const cloud = readerCloud();
  const [books, categories] = await Promise.all([
    cloud.from('books').select('id,title,author,category_id,cover_path,featured').order('created_at', { ascending: false }),
    cloud.from('categories').select('id,name').order('name'),
  ]);
  if (books.error || categories.error) throw new Error('Não foi possível carregar a biblioteca.');
  return { access, books: books.data ?? [], categories: categories.data ?? [] };
}

export async function requireReader(userId?: string) {
  const access = await verifiedAccess();
  if (!access.allowed || (userId && userId !== access.userId)) throw new Error('Acesso indisponível.');
  return access;
}
export async function syncProgress(userId: string) {
  await requireReader(userId);
  await flushProgress(sessionStorage, userId, async row => {
    const cloud = readerCloud();
    const remote = await cloud.from('reading_progress').select('updated_at').eq('user_id', userId).eq('book_id', row.book_id).maybeSingle();
    if (remote.error) throw remote.error;
    if (newerProgress(row, remote.data)) {
      const saved = await cloud.from('reading_progress').upsert(row);
      if (saved.error) throw saved.error;
    }
  });
}
export async function saveProgress(row: ProgressSnapshot) {
  await queueProgress(sessionStorage, row);
  if (navigator.onLine) await syncProgress(row.user_id);
}
export async function loadReader(bookId: string) {
  const access = await requireReader();
  const cloud = readerCloud();
  await syncProgress(access.userId);
  const [book, progress, highlights] = await Promise.all([
    cloud.from('books').select('*').eq('id', bookId).single(),
    cloud.from('reading_progress').select('*').eq('user_id', access.userId).eq('book_id', bookId).maybeSingle(),
    cloud.from('book_highlights').select('*').eq('user_id', access.userId).eq('book_id', bookId).order('page'),
  ]);
  if (book.error || progress.error || highlights.error) throw new Error('Não foi possível abrir o livro.');
  const signed = await cloud.storage.from('books').createSignedUrl(book.data.file_path, 120);
  if (signed.error || !signed.data) throw new Error('Arquivo indisponível.');
  const response = await fetch(signed.data.signedUrl, { cache: 'no-store' });
  if (!response.ok) throw new Error('Não foi possível baixar o PDF.');
  return { access, book: book.data, progress: progress.data, highlights: highlights.data ?? [], bytes: new Uint8Array(await response.arrayBuffer()) };
}
export async function favoriteIds() {
  const access = await requireReader();
  const result = await readerCloud().from('favorites').select('book_id').eq('user_id', access.userId);
  if (result.error) throw result.error;
  return result.data.map(row => row.book_id);
}
export async function setFavorite(bookId: string, enabled: boolean) {
  const access = await requireReader();
  const result = enabled
    ? await readerCloud().from('favorites').upsert({ user_id: access.userId, book_id: bookId })
    : await readerCloud().from('favorites').delete().eq('user_id', access.userId).eq('book_id', bookId);
  if (result.error) throw result.error;
}