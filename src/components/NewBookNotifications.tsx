import { useEffect } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, Check } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";

export function useNewBookNotifications(userId?: string) {
  return useQuery({
    queryKey: ["book-notifications", userId], enabled: !!userId,
    refetchInterval: 30_000,
    queryFn: async () => {
      if (!userId) return [];
      const rows = [];
      for (let offset = 0; ; offset += 1000) {
        const { data, error } = await supabase.from("book_notifications")
          .select("id, book_id, title, author, created_at, read_at")
          .eq("user_id", userId).order("created_at", { ascending: false }).order("id")
          .range(offset, offset + 999);
        if (error) throw new Error("Não foi possível consultar os novos livros.");
        rows.push(...(data ?? []));
        if ((data?.length ?? 0) < 1000) return rows;
      }
    },
  });
}

type Notices = ReturnType<typeof useNewBookNotifications>["data"];

export function NewBookNotifications({ userId, notices, enabled, deliveryOnly = false }: { userId: string | undefined; notices: Notices; enabled: boolean; deliveryOnly?: boolean }) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!userId || !enabled || !notices?.length) return;
    let cancelled = false;
    async function deliver() {
      try {
        if (!("Notification" in window) || Notification.permission !== "granted") return;
        const worker = await navigator.serviceWorker.getRegistration("/notification-worker/");
        if (!worker) return;
        for (const notice of [...(notices ?? [])].reverse()) {
          if (cancelled) return;
          const key = `estante-notifications:${userId}:book:${notice.id}`;
          if (notice.read_at || localStorage.getItem(key)) continue;
          await worker.showNotification("Novo livro no Acervo Digital", {
            body: `${notice.title}${notice.author ? ` — ${notice.author}` : ""}`,
            icon: "/icon-512.png", tag: `book-${notice.id}`, data: { bookId: notice.book_id },
          });
          localStorage.setItem(key, "delivered");
        }
      } catch { /* Inbox remains available when device notifications fail. */ }
    }
    void deliver();
    return () => { cancelled = true; };
  }, [notices, enabled, userId]);

  async function markRead(id: string) {
    if (!userId) return;
    const { error } = await supabase.from("book_notifications").update({ read_at: new Date().toISOString() }).eq("id", id).eq("user_id", userId);
    if (!error) void qc.invalidateQueries({ queryKey: ["book-notifications", userId] });
  }

  if (deliveryOnly || !notices?.length) return null;
  return <section className="space-y-3 border-b pb-4" aria-label="Novos livros">
    <h3 className="text-sm font-semibold">Novos livros</h3>
    <div className="max-h-72 space-y-3 overflow-y-auto">
      {notices.map((notice) => <div key={notice.id} className="space-y-1 border-b pb-2 last:border-0">
        <Link to="/livro/$id" params={{ id: notice.book_id }} onClick={() => void markRead(notice.id)} className="flex items-start gap-2 text-sm font-medium text-primary">
          <BookOpen className="mt-0.5 h-4 w-4 shrink-0" /><span className="min-w-0 break-words">{notice.title}</span>
        </Link>
        {notice.author && <p className="break-words text-xs text-muted-foreground">{notice.author}</p>}
        <div className="flex flex-wrap items-center justify-between gap-1">
          <time className="text-xs text-muted-foreground" dateTime={notice.created_at}>{new Date(notice.created_at).toLocaleDateString("pt-BR")}</time>
          {!notice.read_at && <Button variant="ghost" size="sm" aria-label={`Marcar aviso de ${notice.title} como lido`} onClick={() => void markRead(notice.id)}><Check className="h-4 w-4" />Lida</Button>}
        </div>
      </div>)}
    </div>
  </section>;
}