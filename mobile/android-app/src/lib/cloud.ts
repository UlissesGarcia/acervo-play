import { createClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import config from './cloud-public.json';
import type { VerifiedReaderAccess } from './access';

// Only the public connection is distributed. No password/session survives app restart
// in this preparation stage; native secure persistence needs its own verified adapter.
let instance: ReturnType<typeof createClient<Database>> | undefined;
export function readerCloud() {
  if (!instance) {
    instance = createClient<Database>(config.url, config.publishableKey, {
      auth: { persistSession: false, autoRefreshToken: true, detectSessionInUrl: false },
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