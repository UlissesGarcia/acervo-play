import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Star, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import readingHero from "@/assets/reading-hero.jpg";
import { supabase } from "@/integrations/supabase/client";
import { getMe } from "@/lib/session";
import { AppHeader } from "@/components/AppHeader";
import { Input } from "@/components/ui/input";
import { BookCover } from "@/components/BookCover";
import { FavoriteButton } from "@/components/FavoriteButton";

export const Route = createFileRoute("/_authenticated/biblioteca")({
  head: () => ({ meta: [{ title: "Biblioteca — Acervo Play" }, { name: "description", content: "Seus livros digitais." }, { property: "og:title", content: "Biblioteca — Acervo Play" }, { property: "og:description", content: "Seus livros digitais." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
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
          <p className="mt-2 text-muted-foreground">Sua assinatura está inativa ou expirada. Fale com o administrador para retomar seu acesso.</p>
        </div>
      </div>
    );
  }

  const userId = me.data.user.id;
  const all = data.data?.books ?? [];
  const books = all.filter(
    (b) => (!cat || b.category_id === cat) && `${b.title} ${b.author ?? ""}`.toLowerCase().includes(q.toLowerCase()),
  );
  const featured = !cat && !q ? all.filter((b) => b.featured) : [];
  const cats = data.data?.cats ?? [];

  return (
    <div className="min-h-screen">
      <AppHeader isAdmin={me.data.isAdmin} name={me.data.profile?.name} />
      <section className="editorial-hero text-hero-foreground">
        <img src={readingHero} alt="Livros e fones de ouvido" width={1536} height={1024} className="hero-photo" />
        <div className="mx-auto max-w-6xl px-5 py-9 sm:px-8 sm:py-12">
          <p className="text-xs font-medium uppercase">Leia. Ouça. Aprenda.</p>
          <h1 className="mt-3 max-w-sm text-3xl font-medium leading-snug sm:text-4xl">Seu próximo capítulo<br />começa aqui.</h1>
          <p className="mt-4 text-sm">Olá{me.data.profile?.name ? `, ${me.data.profile.name.split("@")[0]?.trim().split(/\s+/)[0]}` : ""}.</p>
        </div>
      </section>
      <main className="mx-auto max-w-6xl px-5 py-7">
        <div className="relative max-w-xl"><Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" /><Input aria-label="Buscar livro" placeholder="Buscar por livros ou autores..." value={q} onChange={(e) => setQ(e.target.value)} className="h-10 bg-card pl-10" /></div>
        <div className="mt-4 flex gap-2 overflow-x-auto pb-2">
          <Chip active={!cat} onClick={() => setCat(null)}>Todos</Chip>
          {cats.map((c) => <Chip key={c.id} active={cat === c.id} onClick={() => setCat(c.id)}>{c.name}</Chip>)}
        </div>
        {featured.length > 0 && (
          <section className="mt-6 border-b pb-6">
            <h2 className="flex items-center gap-2 text-xl font-bold"><Star className="h-5 w-5 fill-brand-gold text-brand-gold" /> Destaques</h2>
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
          <section className="mt-7"><h2 className="mb-5 text-2xl font-medium">{cat ? cats.find((c) => c.id === cat)?.name : "Explore o acervo"}</h2><div className="grid grid-cols-2 gap-x-5 gap-y-8 sm:grid-cols-3 md:grid-cols-5">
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
              <FavoriteButton userId={userId} bookId={b.id} className="absolute right-2 top-2" />
              </div>
            ))}
          </div></section>
        )}
      </main>
    </div>
  );
}

function Chip({ active, children, onClick }: { active: boolean; children: React.ReactNode; onClick: () => void }) {
  return (
    <Button variant={active ? "default" : "outline"} onClick={onClick} className="shrink-0 rounded-full px-4 text-sm">
      {children}
    </Button>
  );
}
