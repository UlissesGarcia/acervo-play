import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router';
import { useSuspenseQuery, useQuery, queryOptions } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Brand } from '@/components/Brand';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { authorizedLibrary, favoriteIds, readerCloud, verifiedAccess, setFavorite, syncProgress } from '../lib/cloud';
import { Heart, Search, Star } from 'lucide-react';
import { sessionStorage } from '../lib/secure-storage';
import { progressKey } from '../lib/sync';
import readingHero from '@/assets/reading-hero.jpg';

const libraryOptions = (userId: string) =>
  queryOptions({
    queryKey: ['android-library', userId],
    queryFn: authorizedLibrary,
    staleTime: 0,
  });

const progressOptions = (userId: string) =>
  queryOptions({
    queryKey: ['android-reading-progress', userId],
    queryFn: async () => {
      const result = await readerCloud()
        .from('reading_progress')
        .select('book_id,page,total_pages')
        .eq('user_id', userId);

      if (result.error) throw result.error;
      return result.data ?? [];
    },
    staleTime: 0,
  });

export const Route = createFileRoute('/biblioteca')({
  ssr: false,
  beforeLoad: async () => {
    let access;
    try {
      access = await verifiedAccess();
    } catch {
      throw redirect({ to: '/' });
    }
    if (!access.allowed) throw redirect({ to: '/' });
    return { access };
  },
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(
      libraryOptions(context.access.userId),
    ),
  head: () => ({
    meta: [
      { title: 'Biblioteca — Acervo Play' },
      { name: 'description', content: 'Sua biblioteca digital Acervo Play.' },
    ],
  }),
  component: Library,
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

function Library() {
  const { access, queryClient } = Route.useRouteContext();
  const navigate = useNavigate();

  const { data } = useSuspenseQuery(
    libraryOptions(access.userId),
  );

  const progressQuery = useQuery(
    progressOptions(access.userId),
  );

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void favoriteIds()
      .then(setFavorites)
      .catch(() => setError('Não foi possível carregar favoritos.'));

    void syncProgress(access.userId).catch(() => {});
  }, [access.userId]);

  async function favorite(id: string) {
    setBusy(true);
    setError('');

    try {
      const enabled = !favorites.includes(id);
      await setFavorite(id, enabled);
      setFavorites(await favoriteIds());
    } catch {
      setError('Não foi possível atualizar o favorito.');
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    setError('');
    await queryClient.cancelQueries();
    queryClient.clear();

    await sessionStorage
      .removeItem(progressKey(access.userId))
      .catch(() => {});

    try {
      await readerCloud().auth.signOut({ scope: 'local' });
      await navigate({ to: '/', replace: true });
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Não foi possível sair.',
      );
    }
  }

  const categories = data.categories ?? [];
  const progress = progressQuery.data ?? [];

  const matchingBooks = data.books.filter((book) => {
    const matchesCategory =
      !category || book.category_id === category;

    const matchesSearch =
      `${book.title} ${book.author ?? ''}`
        .toLocaleLowerCase('pt-BR')
        .includes(search.toLocaleLowerCase('pt-BR'));

    const matchesFavorite =
      !onlyFavorites || favorites.includes(book.id);

    return matchesCategory && matchesSearch && matchesFavorite;
  });

  const featured =
    !category && !search && !onlyFavorites
      ? data.books.filter((book) => book.featured)
      : [];

  const firstName =
    access.name?.includes('@')
      ? access.name.split('@')[0]
      : access.name?.trim().split(/\s+/)[0];

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b bg-card/95 px-4 py-3 backdrop-blur">
        <Brand />

        <div className="flex items-center gap-2">
          <Button
            variant={onlyFavorites ? 'default' : 'outline'}
            size="sm"
            aria-pressed={onlyFavorites}
            onClick={() => {
              setOnlyFavorites((value) => !value);
              setCategory(null);
            }}
          >
            <Heart className="mr-1 size-4" />
            Favoritos
          </Button>

          <Button variant="ghost" size="sm" onClick={logout}>
            Sair
          </Button>
        </div>
      </header>

      <section className="editorial-hero text-hero-foreground">
        <img
          src={readingHero}
          alt="Livros e fones de ouvido"
          className="hero-photo"
        />

        <div className="mx-auto max-w-6xl px-5 py-9 sm:px-8 sm:py-12">
          <p className="text-xs font-medium uppercase tracking-widest">
            Leia. Ouça. Aprenda.
          </p>

          <h1 className="mt-3 max-w-sm text-3xl font-medium leading-snug sm:text-4xl">
            Seu próximo capítulo
            <br />
            começa aqui.
          </h1>

          <p className="mt-4 text-sm">
            Olá{firstName ? `, ${firstName}` : ''}.
          </p>
        </div>
      </section>

      <main className="mx-auto max-w-6xl px-5 py-7">
        {error && (
          <p role="alert" className="mb-4 text-sm text-destructive">
            {error}
          </p>
        )}

        <div className="relative max-w-xl">
          <Search className="pointer-events-none absolute left-3 top-3 size-4 text-muted-foreground" />

          <Input
            aria-label="Buscar livro"
            placeholder="Buscar por livros ou autores..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-10 bg-card pl-10"
          />
        </div>

        <div className="mt-4 flex gap-2 overflow-x-auto pb-2">
          <Button
            size="sm"
            variant={!category ? 'default' : 'outline'}
            className="shrink-0 rounded-full"
            onClick={() => setCategory(null)}
          >
            Todos
          </Button>

          {categories.map((item) => (
            <Button
              key={item.id}
              size="sm"
              variant={category === item.id ? 'default' : 'outline'}
              className="shrink-0 rounded-full"
              onClick={() => setCategory(item.id)}
            >
              {item.name}
            </Button>
          ))}
        </div>

        {featured.length > 0 && (
          <section className="mt-6 border-b pb-6">
            <h2 className="flex items-center gap-2 text-xl font-bold">
              <Star className="size-5 fill-brand-gold text-brand-gold" />
              Destaques
            </h2>

            <div className="mt-3 flex gap-4 overflow-x-auto pb-3">
              {featured.map((book) => (
                <button
                  key={book.id}
                  type="button"
                  onClick={() =>
                    navigate({
                      to: '/livro/$id',
                      params: { id: book.id },
                    })
                  }
                  className="w-32 shrink-0 text-left sm:w-36"
                >
                  <Cover
                    path={book.cover_path}
                    title={book.title}
                  />
                  <p className="mt-2 break-words text-sm font-semibold">
                    {book.title}
                  </p>
                </button>
              ))}
            </div>
          </section>
        )}

        <section className="mt-7">
          <h2 className="mb-5 text-2xl font-medium">
            {onlyFavorites
              ? 'Seus favoritos'
              : category
                ? categories.find((item) => item.id === category)?.name
                : 'Explore o acervo'}
          </h2>

          {matchingBooks.length === 0 ? (
            <p className="mt-10 text-center text-muted-foreground">
              Nenhum livro encontrado.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-x-5 gap-y-8 sm:grid-cols-3 md:grid-cols-5">
              {matchingBooks.map((book) => {
                const reading = progress.find(
                  (item) => item.book_id === book.id,
                );

                const percentage =
                  reading?.total_pages && reading.total_pages > 0
                    ? Math.min(
                        100,
                        Math.round(
                          (reading.page / reading.total_pages) * 100,
                        ),
                      )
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
                      <Cover
                        path={book.cover_path}
                        title={book.title}
                      />

                      <h3 className="mt-2 break-words text-sm font-semibold">
                        {book.title}
                      </h3>

                      {book.author && (
                        <p className="text-xs text-muted-foreground">
                          {book.author}
                        </p>
                      )}

                      {reading?.total_pages ? (
                        <div className="mt-3">
                          <div className="h-1 overflow-hidden rounded-full bg-muted">
                            <div
                              className="h-full rounded-full bg-primary"
                              style={{ width: `${percentage}%` }}
                            />
                          </div>

                          <p className="mt-1 text-xs text-primary">
                            Continuar · pág. {reading.page}/
                            {reading.total_pages}
                          </p>
                        </div>
                      ) : null}
                    </button>

                    <div className="mt-2 flex items-center justify-between gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        className="min-w-0 flex-1"
                        onClick={() =>
                          navigate({
                            to: '/livro/$id',
                            params: { id: book.id },
                          })
                        }
                      >
                        Ler
                      </Button>

                      <Button
                        variant="ghost"
                        size="icon"
                        disabled={busy}
                        aria-label={`Favoritar ${book.title}`}
                        aria-pressed={favorites.includes(book.id)}
                        onClick={() => favorite(book.id)}
                      >
                        <Heart
                          className={
                            favorites.includes(book.id)
                              ? 'size-4 fill-primary text-primary'
                              : 'size-4'
                          }
                        />
                      </Button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
            }
                              
