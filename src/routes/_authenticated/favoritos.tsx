import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Heart } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { getMe } from "@/lib/session";
import { AppHeader } from "@/components/AppHeader";
import { BookCover } from "@/components/BookCover";
import { FavoriteButton } from "@/components/FavoriteButton";

export const Route = createFileRoute("/_authenticated/favoritos")({
  head: () => ({ meta: [{ title: "Favoritos — Acervo Digital" }, { name: "description", content: "Seus livros favoritos." }, { property: "og:title", content: "Favoritos — Acervo Digital" }, { property: "og:description", content: "Seus livros favoritos." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Favorites,
});

function Favorites() {
  const me = useQuery({ queryKey: ["me"], queryFn: getMe });
  const data = useQuery({
    queryKey: ["favoritesList", me.data?.user.id],
    enabled: !!me.data?.user.id,
    queryFn: async () => {
      const userId = me.data!.user.id;
      const { data: favs } = await supabase.from("favorites").select("book_id").eq("user_id", userId);
      const ids = (favs ?? []).map((f) => f.book_id);
      if (ids.length === 0) return [];
      const { data: books } = await supabase.from("books").select("*").in("id", ids);
      return books ?? [];
    },
  });

  if (me.isLoading) return <div className="p-10 text-center text-muted-foreground">Carregando...</div>;

  const books = data.data ?? [];

  return (
    <div className="min-h-screen">
      <AppHeader isAdmin={me.data?.isAdmin} />
      <main className="mx-auto max-w-6xl px-4 py-6">
        <h1 className="flex items-center gap-2 text-3xl font-bold"><Heart className="h-7 w-7 fill-red-500 text-red-500" /> Favoritos</h1>
        {books.length === 0 ? (
          <p className="mt-10 text-center text-muted-foreground">Você ainda não favoritou nenhum livro. Toque no coração de um livro na biblioteca.</p>
        ) : (
          <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-5">
            {books.map((b) => (
              <div key={b.id} className="group relative">
                <Link to="/livro/$id" params={{ id: b.id }}>
                  <BookCover path={b.cover_path} title={b.title} author={b.author} />
                  <div className="mt-2"><p className="break-words text-sm font-semibold">{b.title}</p>{b.author && <p className="text-xs text-muted-foreground">{b.author}</p>}</div>
                </Link>
                {me.data && <FavoriteButton userId={me.data.user.id} bookId={b.id} className="absolute right-2 top-2" />}
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
