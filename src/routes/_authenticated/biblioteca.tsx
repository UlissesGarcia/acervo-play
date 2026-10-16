import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Star } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { getMe } from "@/lib/session";
import { AppHeader } from "@/components/AppHeader";
import { Input } from "@/components/ui/input";
import { BookCover } from "@/components/BookCover";
import { FavoriteButton } from "@/components/FavoriteButton";

export const Route = createFileRoute("/_authenticated/biblioteca")({
  head: () => ({ meta: [{ title: "Biblioteca — Estante" }, { name: "description", content: "Seus livros digitais." }, { property: "og:title", content: "Biblioteca — Estante" }, { property: "og:description", content: "Seus livros digitais." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Library,
});

function Library() {
  const me = useQuery({ queryKey: ["me"], queryFn: getMe });
  const data = useQuery({
    queryKey: ["library"],
    enabled: !!me.data?.hasAccess,
    queryFn: async () => {
      const userId = me.data?.user.id;
      if (!userId) throw new Error("Entre para acessar a biblioteca.");
      const [c, b, p] = await Promise.all([
        supabase.from("categories").select("*").order("name"),
        supabase.from("books").select("*").order("created_at", { ascending: false }),
        supabase.from("reading_progress").select("book_id,page,total_pages").eq("user_id", userId),
      ]);
      return { cats: c.data ?? [], books: b.data ?? [], prog: p.data ?? [] };
    },
  });
  const [cat, setCat] = useState<string | null>(null);
  const [q, setQ] = useState("");

  if (me.isLoading) return <div className="p-10 text-center text-muted-foreground">Carregando...</div>;

  if (!me.data?.hasAccess) {
    return (
      <div><AppHeader />
        <div className="mx-auto max-w-md p-10 text-center">
          <h1 className="text-2xl font-bold">Acesso indisponível</h1>
          <p className="mt-2 text-muted-foreground">Sua assinatura está inativa ou expirada. Fale com o administrador para renovar.</p>
        </div>
      </div>
    );
  }

  const all = data.data?.books ?? [];
  const books = all.filter(
    (b) => (!cat || b.category_id === cat) && b.title.toLowerCase().includes(q.toLowerCase()),
  );
  const featured = !cat && !q ? all.filter((b) => b.featured) : [];
  const cats = data.data?.cats ?? [];

  return (
    <div className="min-h-screen">
      <AppHeader isAdmin={me.data.isAdmin} name={me.data.profile?.name} />
      <main className="mx-auto max-w-6xl px-4 py-6">
        <h1 className="text-3xl font-bold">Olá{me.data.profile?.name ? `, ${me.data.profile.name.split("@")[0]}` : ""}</h1>
        <Input placeholder="Buscar livro..." value={q} onChange={(e) => setQ(e.target.value)} className="mt-4 max-w-md" />
        <div className="mt-4 flex gap-2 overflow-x-auto pb-2">
          <Chip active={!cat} onClick={() => setCat(null)}>Todos</Chip>
          {cats.map((c) => <Chip key={c.id} active={cat === c.id} onClick={() => setCat(c.id)}>{c.name}</Chip>)}
        </div>
        {featured.length > 0 && (
          <section className="mt-6">
            <h2 className="flex items-center gap-2 text-xl font-bold"><Star className="h-5 w-5 fill-amber-400 text-amber-400" /> Destaques</h2>
            <div className="mt-3 flex gap-4 overflow-x-auto pb-2">
              {featured.map((b) => (
                <Link key={b.id} to="/livro/$id" params={{ id: b.id }} className="group w-32 shrink-0 sm:w-36">
                  <BookCover path={b.cover_path} title={b.title} author={b.author} />
                  {b.cover_path && <p className="mt-2 break-words text-sm font-semibold">{b.title}</p>}
                </Link>
              ))}
            </div>
          </section>
        )}
        {books.length === 0 ? (
          <p className="mt-10 text-center text-muted-foreground">Nenhum livro encontrado.</p>
        ) : (
          <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-5">
            {books.map((b) => (
              <div key={b.id} className="group relative">
              <Link to="/livro/$id" params={{ id: b.id }} className="group">
                <BookCover path={b.cover_path} title={b.title} author={b.author} />
                {b.cover_path && <div className="mt-2"><p className="break-words text-sm font-semibold">{b.title}</p>{b.author && <p className="text-xs text-muted-foreground">{b.author}</p>}</div>}
                {(() => {
                  const pr = data.data?.prog.find((x) => x.book_id === b.id);
                  if (!pr?.total_pages) return null;
                  return (
                    <div className="mt-2">
                      <div className="h-1 overflow-hidden rounded-full bg-muted"><div className="h-full bg-primary" style={{ width: `${(pr.page / pr.total_pages) * 100}%` }} /></div>
                      <p className="mt-1 text-xs text-primary">Continuar · pág. {pr.page}/{pr.total_pages}</p>
                    </div>
                  );
                })()}
                <p className="mt-1 text-xs text-muted-foreground">{cats.find((c) => c.id === b.category_id)?.name}</p>
              </Link>
              <FavoriteButton userId={me.data!.user.id} bookId={b.id} className="absolute right-2 top-2" />
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

function Chip({ active, children, onClick }: { active: boolean; children: React.ReactNode; onClick: () => void }) {
  return (
    <button onClick={onClick} className={`whitespace-nowrap rounded-full border px-4 py-1.5 text-sm ${active ? "bg-primary text-primary-foreground" : "bg-card"}`}>
      {children}
    </button>
  );
}
