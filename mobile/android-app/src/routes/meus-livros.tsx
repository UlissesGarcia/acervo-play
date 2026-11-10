
import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router';
import { useSuspenseQuery, useQueryClient, queryOptions } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { BookMarked, Heart } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ReaderMenu } from '../components/ReaderMenu';
import {
  readerCloud,
  verifiedAccess,
  favoriteIds,
  setFavorite,
  syncProgress,
} from '../lib/cloud';

const myBooksOptions = queryOptions({
  queryKey: ['android-my-books'],
  queryFn: async () => {
    const access = await verifiedAccess();

    if (!access.allowed) throw new Error('Acesso indisponível.');

    await syncProgress(access.userId);

    const cloud = readerCloud();

    const { data: progress, error: progressError } = await cloud
      .from('reading_progress')
      .select('book_id,page,total_pages,updated_at')
      .eq('user_id', access.userId)
      .order('updated_at', { ascending: false });

    if (progressError) throw progressError;

    const rows = progress ?? [];

    if (rows.length === 0) return [];

    const { data: books, error: booksError } = await cloud
      .from('books')
      .select('id,title,author,cover_path')
      .in('id', rows.map(row => row.book_id));

    if (booksError) throw booksError;

    const byId = new Map((books ?? []).map(book => [book.id, book]));

    return rows
      .filter(row => byId.has(row.book_id))
      .map(row => ({
        ...row,
        book: byId.get(row.book_id)!,
      }));
  },
  staleTime: 0,
});

export const Route = createFileRoute('/meus-livros')({
  ssr: false,

  beforeLoad: async () => {
    try {
      const access = await verifiedAccess();
      if (!access.allowed) throw new Error();
    } catch {
      throw redirect({ to: '/' });
    }
  },

  loader: ({ context }) =>
    context.queryClient.ensureQueryData(myBooksOptions),

  head: () => ({
    meta: [
      { title: 'Meus livros — Acervo Play' },
      { name: 'description', content: 'Livros que você está lendo.' },
    ],
  }),

  component: MyBooks,
});

function Cover({
  path,
  title,
}: {
  path: string | null;
  title: string;
}) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    if (path) {
      void readerCloud()
        .storage.from('books')
        .createSignedUrl(path, 3600)
        .then(({ data }) => {
          if (active) setUrl(data?.signedUrl ?? null);
        });
    } else {
      setUrl(null);
    }

    return () => {
      active = false;
    };
  }, [path]);

  return (
    <div className="aspect-[2/3] w-full overflow-hidden rounded-lg bg-hero shadow-md">
      {url ? (
        <img
          src={url}
          alt={`Capa de ${title}`}
          className="h-full w-full object-contain"
          loading="lazy"
        />
      ) : (
        <div className="flex h-full flex-col justify-between p-3 text-primary-foreground">
          <span className="text-lg">📖</span>
          <p className="break-words font-serif text-sm font-bold">
            {title}
          </p>
        </div>
      )}
    </div>
  );
}

function MyBooks() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: items } = useSuspenseQuery(myBooksOptions);

  const [favorites, setFavorites] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    void favoriteIds()
      .then(setFavorites)
      .catch(() => setError('Não foi possível carregar favoritos.'));
  }, []);

  async function toggleFavorite(bookId: string) {
    setBusy(true);
    setError('');

    try {
      const enabled = !favorites.includes(bookId);

      await setFavorite(bookId, enabled);
      setFavorites(await favoriteIds());

      await queryClient.invalidateQueries({
        queryKey: ['android-favorites'],
      });

      await queryClient.invalidateQueries({
        queryKey: ['android-library'],
      });
    } catch {
      setError('Não foi possível atualizar o favorito.');
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    setError('');

    try {
      await queryClient.cancelQueries();
      queryClient.clear();

      await readerCloud().auth.signOut({ scope: 'local' });

      await navigate({ to: '/', replace: true });
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Não foi possível sair.',
      );
    }
  }

  return (
    <div className="min-h-dvh">
      <ReaderMenu onLogout={logout} />

      <main className="mx-auto max-w-6xl px-5 py-7">
        <h1 className="flex items-center gap-2 text-3xl font-bold">
          <BookMarked className="size-7 text-primary" />
          Meus livros
        </h1>

        {error && (
          <p role="alert" className="mt-4 text-sm text-destructive">
            {error}
          </p>
        )}

        {items.length === 0 ? (
          <p className="mt-10 text-center text-muted-foreground">
            Você ainda não começou nenhum livro. Abra um livro na biblioteca e ele aparecerá aqui.
          </p>
        ) : (
          <div className="mt-6 grid grid-cols-2 gap-x-5 gap-y-8 sm:grid-cols-3 md:grid-cols-5">
            {items.map(({ book, page, total_pages }) => {
              const percentage =
                total_pages && total_pages > 0
                  ? Math.min(100, Math.round((page / total_pages) * 100))
                  : 0;

              return (
                <article key={book.id} className="min-w-0">
                  <button
                    type="button"
                    className="block w-full text-left"
                    onClick={() =>
                      navigate({
                        to: '/livro/$id',
                        params: { id: book.id },
                      })
                    }
                  >
                    <Cover path={book.cover_path} title={book.title} />

                    <h2 className="mt-2 break-words text-sm font-semibold">
                      {book.title}
                    </h2>

                    {book.author && (
                      <p className="text-xs text-muted-foreground">
                        {book.author}
                      </p>
                    )}

                    {total_pages ? (
                      <div className="mt-2">
                        <div className="h-1 overflow-hidden rounded-full bg-muted">
                          <div
                            className="h-full rounded-full bg-primary"
                            style={{ width: `${percentage}%` }}
                          />
                        </div>

                        <p className="mt-1 text-xs text-primary">
                          Continuar · pág. {page}/{total_pages}
                        </p>
                      </div>
                    ) : null}
                  </button>

                  <Button
                    className="mt-2 w-full"
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => toggleFavorite(book.id)}
                  >
                    <Heart
                      className={
                        favorites.includes(book.id)
                          ? 'mr-1 size-4 fill-primary text-primary'
                          : 'mr-1 size-4'
                      }
                    />
                    {favorites.includes(book.id) ? 'Favoritado' : 'Favoritar'}
                  </Button>
                </article>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
