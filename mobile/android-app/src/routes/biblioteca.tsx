import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router';
import { useSuspenseQuery, queryOptions } from '@tanstack/react-query';
import { Brand } from '@/components/Brand';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useEffect, useState } from 'react';
import { authorizedLibrary, favoriteIds, readerCloud, verifiedAccess, setFavorite, syncProgress } from '../lib/cloud';
import { Heart } from 'lucide-react';
import { sessionStorage } from '../lib/secure-storage';
import { progressKey } from '../lib/sync';

const libraryOptions = (userId: string) => queryOptions({ queryKey: ['android-library', userId], queryFn: authorizedLibrary, staleTime: 0 });
export const Route = createFileRoute('/biblioteca')({
  ssr: false,
  beforeLoad: async () => {
    let access;
    try { access = await verifiedAccess(); } catch { throw redirect({ to: '/' }); }
    if (!access.allowed) throw redirect({ to: '/' });
    return { access };
  },
  loader: ({ context }) => context.queryClient.ensureQueryData(libraryOptions(context.access.userId)),
  head: () => ({ meta: [
    { title: 'Biblioteca Android — Acervo Play' }, { name: 'description', content: 'Sua biblioteca autorizada do Acervo Play.' },
    { property: 'og:title', content: 'Biblioteca Android — Acervo Play' }, { property: 'og:description', content: 'Sua biblioteca autorizada do Acervo Play.' },
    { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' },
  ] }),
  component: Library,
});

function Cover({ path, title }: { path: string | null; title: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    if (path) void readerCloud().storage.from('books').createSignedUrl(path, 3600).then(({ data }) => { if (active) setUrl(data?.signedUrl ?? null); });
    return () => { active = false; };
  }, [path]);
  return url ? <img src={url} alt={`Capa de ${title}`} className="aspect-[2/3] w-full rounded-md object-cover" /> : <div className="flex aspect-[2/3] items-center justify-center rounded-md bg-secondary p-3 text-center font-serif">{title}</div>;
}
function Library() {
  const { access, queryClient } = Route.useRouteContext();
  const navigate = useNavigate();
  const { data } = useSuspenseQuery(libraryOptions(access.userId));
  const [search, setSearch] = useState('');
  const [favorites, setFavorites] = useState<string[]>([]);
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { void favoriteIds().then(setFavorites).catch(() => setError('Não foi possível carregar favoritos.')); void syncProgress(access.userId).catch(() => {}); }, [access.userId]);
  async function favorite(id: string) {
    setBusy(true); setError('');
    try { const enabled = !favorites.includes(id); await setFavorite(id, enabled); setFavorites(await favoriteIds()); }
    catch { setError('Não foi possível atualizar o favorito.'); } finally { setBusy(false); }
  }
  useEffect(() => {
    const revalidate = () => { if (document.visibilityState === 'visible') void queryClient.invalidateQueries({ queryKey: ['android-library', access.userId] }); };
    document.addEventListener('visibilitychange', revalidate); window.addEventListener('online', revalidate);
    return () => { document.removeEventListener('visibilitychange', revalidate); window.removeEventListener('online', revalidate); };
  }, [access.userId, queryClient]);
  async function logout() {
    setError(''); await queryClient.cancelQueries(); queryClient.clear();
    // A queue-cleanup failure must not keep the session signed in.
    await sessionStorage.removeItem(progressKey(access.userId)).catch(() => {});
    try { await readerCloud().auth.signOut({ scope: 'local' }); await navigate({ to: '/', replace: true }); }
    catch (e) { setError(e instanceof Error ? e.message : 'Não foi possível sair.'); }
  }
  const books = data.books.filter(book => (!onlyFavorites || favorites.includes(book.id)) && `${book.title} ${book.author ?? ''}`.toLocaleLowerCase('pt-BR').includes(search.toLocaleLowerCase('pt-BR')));
  return <div className="min-h-dvh">
    <header className="flex items-center justify-between gap-3 border-b px-5 py-4"><Brand /><Button variant="ghost" onClick={logout}>Sair</Button></header>
    <main className="mx-auto max-w-6xl px-5 py-7"><div className="flex items-center justify-between gap-3"><h1 className="text-2xl font-medium">Biblioteca</h1><Button variant={onlyFavorites ? 'default' : 'outline'} aria-pressed={onlyFavorites} onClick={() => setOnlyFavorites(value => !value)}><Heart className="size-4" />Favoritos</Button></div>
      {error && <p role="alert" className="mt-4 text-sm text-destructive">{error}</p>}
      <Input className="mt-5 max-w-xl" aria-label="Buscar livro" placeholder="Buscar por livros ou autores..." value={search} onChange={e => setSearch(e.target.value)} />
      <div className="mt-7 grid grid-cols-2 gap-x-5 gap-y-8 sm:grid-cols-3 md:grid-cols-5">{books.map(book => <article key={book.id}><Cover path={book.cover_path} title={book.title} /><h2 className="mt-2 break-words text-sm font-semibold">{book.title}</h2><p className="text-xs text-muted-foreground">{book.author}</p><div className="mt-2 flex items-center gap-1"><Button variant="outline" size="sm" className="min-w-0 flex-1" onClick={() => navigate({ to: '/livro/$id', params: { id: book.id } })}>Ler</Button><Button variant="ghost" size="icon" disabled={busy} aria-label={`Favoritar ${book.title}`} title="Favoritar" aria-pressed={favorites.includes(book.id)} onClick={() => favorite(book.id)}><Heart className={favorites.includes(book.id) ? 'size-4 fill-primary text-primary' : 'size-4'} /></Button></div></article>)}</div>
      {!books.length && <p className="mt-10 text-muted-foreground">Nenhum livro encontrado.</p>}
    </main>
  </div>;
}