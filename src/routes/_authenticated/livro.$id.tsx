import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/livro/$id")({
  head: () => ({ meta: [{ title: "Lendo — Estante" }, { name: "description", content: "Leitor de livros." }, { property: "og:title", content: "Lendo — Estante" }, { property: "og:description", content: "Leitor de livros." }] }),
  component: Reader,
});

function Reader() {
  const { id } = Route.useParams();
  const q = useQuery({
    queryKey: ["book", id],
    queryFn: async () => {
      const { data: book, error } = await supabase.from("books").select("*").eq("id", id).single();
      if (error) throw error;
      const { data: s } = await supabase.storage.from("books").createSignedUrl(book.file_path, 60 * 60);
      return { book, url: s?.signedUrl };
    },
  });

  return (
    <div className="flex h-screen flex-col">
      <div className="flex items-center justify-between gap-2 border-b bg-card px-3 py-2">
        <Button asChild variant="ghost" size="sm"><Link to="/biblioteca"><ArrowLeft className="h-4 w-4" /> Voltar</Link></Button>
        <p className="truncate font-serif font-semibold">{q.data?.book.title}</p>
        {q.data?.url && (
          <Button asChild variant="ghost" size="sm"><a href={q.data.url} target="_blank" rel="noreferrer"><ExternalLink className="h-4 w-4" /></a></Button>
        )}
      </div>
      {q.isLoading && <p className="p-10 text-center text-muted-foreground">Abrindo livro...</p>}
      {q.error && <p className="p-10 text-center text-muted-foreground">Sem acesso a este livro.</p>}
      {q.data?.url && <iframe src={q.data.url} title={q.data.book.title} className="w-full flex-1 bg-muted" />}
    </div>
  );
}
