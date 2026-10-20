import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { BookMarked } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { getMe } from "@/lib/session";
import { AppHeader } from "@/components/AppHeader";
import { BookCover } from "@/components/BookCover";
import { FavoriteButton } from "@/components/FavoriteButton";

export const Route = createFileRoute("/_authenticated/meus-livros")({
  head: () => ({ meta: [{ title: "Meus livros — Acervo Digital" }, { name: "description", content: "Livros que você está lendo." }, { property: "og:title", content: "Meus livros — Acervo Digital" }, { property: "og:description", content: "Livros que você está lendo." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: MyBooks,
});

function MyBooks() {
  const me = useQuery({ queryKey: ["me"], queryFn: getMe });
  const data = useQuery({
    queryKey: ["myBooks", me.data?.user.id],
    enabled: !!me.data?.user.id,
    queryFn: async () => {
      const userId = me.data!.user.id;
      const { data: prog } = await supabase.from("reading_progress").select("book_id,page,total_pages,updated_at").eq("user_id", userId).order("updated_at", { ascending: false });
      const rows = prog ?? [];
      if (rows.length === 0) return [];
      const { data: books } = await supabase.from("books").select("*").in("id", rows.map((r) => r.book_id));
      const byId = new Map((books ?? []).map((b) => [b.id, b]));
      return rows.filter((r) => byId.has(r.book_id)).map((r) => ({ ...r, book: byId.get(r.book_id)! }));
    },
  });

  if (me.isLoading) return <div className="p-10 text-center text-muted-foreground">Carregando...</div>;

  const items = data.data ?? [];

  return (
    <div className="min-h-screen">
      <AppHeader isAdmin={me.data?.isAdmin} />
      <main className="mx-auto max-w-6xl px-4 py-6">
        <h1 className="flex items-center gap-2 text-3xl font-bold"><BookMarked className="h-7 w-7 text-primary" /> Meus livros</h1>
        {items.length === 0 ? (
          <p className="mt-10 text-center text-muted-foreground">Você ainda não começou nenhum livro. Abra um livro na biblioteca e ele aparecerá aqui.</p>
        ) : (
          <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-5">
            {items.map(({ book: b, page, total_pages }) => (
              <div key={b.id} className="group relative">
                <Link to="/livro/$id" params={{ id: b.id }}>
                  <BookCover path={b.cover_path} title={b.title} author={b.author} />
                  <div className="mt-2"><p className="break-words text-sm font-semibold">{b.title}</p>{b.author && <p className="text-xs text-muted-foreground">{b.author}</p>}</div>
                  {total_pages ? (
                    <div className="mt-2">
                      <div className="h-1 overflow-hidden rounded-full bg-muted"><div className="h-full bg-primary" style={{ width: `${(page / total_pages) * 100}%` }} /></div>
                      <p className="mt-1 text-xs text-primary">Continuar · pág. {page}/{total_pages}</p>
                    </div>
                  ) : null}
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
