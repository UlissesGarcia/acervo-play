    
import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router';
import { queryOptions, useSuspenseQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Heart } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ReaderMenu } from '../components/ReaderMenu';
import {
  authorizedLibrary,
  favoriteIds,
  setFavorite,
  verifiedAccess,
  readerCloud,
} from '../lib/cloud';

const favoritesOptions = queryOptions({
  queryKey: ['android-favorites'],
  queryFn: async () => {
    const [library, ids] = await Promise.all([
      authorizedLibrary(),
      favoriteIds(),
    ]);

    return library.books.filter(book => ids.includes(book.id));
  },
  staleTime: 0,
});

export const Route = createFileRoute('/favoritos')({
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
    context.queryClient.ensureQueryData(favoritesOptions),

  head: () => ({
    meta: [
      { title: 'Favoritos — Acervo Play' },
      { name: 'description', content: 'Seus livros favoritos.' },
    ],
  }),

  component: Favorites,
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

function Favorites() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: books } = useSuspenseQuery(favoritesOptions);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function removeFavorite(bookId: string) {
    setBusy(true);
    setError('');

    try {
      await setFavorite(bookId, false);

      await queryClient.invalidateQueries({
        queryKey: ['android-favorites'],
      });

      await queryClient.invalidateQueries({
        queryKey: ['android-library'],
      });
    } catch {
      setError('Não foi possível atualizar seus favoritos.');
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
          <Heart className="size-7 fill-primary text-primary" />
          Favoritos
        </h1>

        {error && (
          <p role="alert" className="mt-4 text-sm text-destructive">
            {error}
          </p>
        )}

        {books.length === 0 ? (
          <p className="mt-10 text-center text-muted-foreground">
            Você ainda não favoritou nenhum livro. Toque no coração de um livro na biblioteca.
          </p>
        ) : (
          <div className="mt-6 grid grid-cols-2 gap-x-5 gap-y-8 sm:grid-cols-3 md:grid-cols-5">
            {books.map(book => (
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
                  <Cover
                    path={book.cover_path}
                    title={book.title}
                  />

                  <h2 className="mt-2 break-words text-sm font-semibold">
                    {book.title}
                  </h2>

                  {book.author && (
                    <p className="text-xs text-muted-foreground">
                      {book.author}
                    </p>
                  )}
                </button>

                <Button
                  className="mt-2 w-full"
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => removeFavorite(book.id)}
                >
                  <Heart className="mr-1 size-4 fill-primary text-primary" />
                  Remover
                </Button>
              </article>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
