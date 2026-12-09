import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { Bell, BellRing, BookOpen, Check, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { readerCloud } from '../lib/cloud';

type BookNotice = {
  id: string;
  book_id: string;
  title: string;
  author: string | null;
  created_at: string;
  read_at: string | null;
};

export function NotificationBell({ userId }: { userId: string }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [notices, setNotices] = useState<BookNotice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    const result = await (readerCloud() as any)
      .from('book_notifications')
      .select('id,book_id,title,author,created_at,read_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(50);
    if (result.error) {
      setError('Não foi possível consultar as notificações.');
    } else {
      setError('');
      setNotices((result.data ?? []) as BookNotice[]);
    }
    setLoading(false);
  }, [userId]);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), 30_000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  async function markRead(id: string) {
    const result = await (readerCloud() as any)
      .from('book_notifications')
      .update({ read_at: new Date().toISOString() })
      .eq('id', id)
      .eq('user_id', userId);
    if (!result.error) {
      setNotices((current) => current.map((item) =>
        item.id === id ? { ...item, read_at: new Date().toISOString() } : item,
      ));
    }
  }

  async function openBook(notice: BookNotice) {
    if (!notice.read_at) await markRead(notice.id);
    setOpen(false);
    await navigate({ to: '/livro/$id', params: { id: notice.book_id } });
  }

  const unread = notices.some((notice) => !notice.read_at);

  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        className="relative shrink-0"
        aria-label={unread ? `Notificações, ${notices.filter((notice) => !notice.read_at).length} não lidas` : "Notificações"}
        title="Notificações"
        aria-expanded={open}
        onClick={() => { setOpen((value) => !value); void refresh(); }}
      >
        {unread ? <BellRing className="size-5" /> : <Bell className="size-5" />}
        {unread && <span className="absolute right-1 top-1 size-2 rounded-full bg-primary" />}
      </Button>

      {open && (
        <div className="fixed inset-0 z-50 bg-black/40" onClick={() => setOpen(false)}>
          <section
            role="dialog"
            aria-modal="true"
            aria-label="Notificações"
            className="absolute right-3 top-16 flex max-h-[min(75dvh,560px)] w-[min(92vw,380px)] flex-col overflow-hidden rounded-xl border bg-card p-4 shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-serif text-lg font-semibold">Notificações</h2>
              <Button variant="ghost" size="icon" aria-label="Fechar notificações" onClick={() => setOpen(false)}>
                <X className="size-5" />
              </Button>
            </div>

            {error && <p role="alert" className="mb-3 text-sm text-destructive">{error}</p>}
            {loading ? (
              <p className="py-5 text-sm text-muted-foreground">Consultando notificações…</p>
            ) : notices.length === 0 ? (
              <p className="py-5 text-sm text-muted-foreground">Nenhuma notificação no momento.</p>
            ) : (
              <div className="min-h-0 space-y-3 overflow-y-auto">
                <h3 className="text-sm font-semibold">Novos livros</h3>
                {notices.map((notice) => (
                  <article key={notice.id} className="border-b pb-3 last:border-0">
                    <button type="button" className="flex w-full items-start gap-2 text-left text-sm font-medium text-primary" onClick={() => void openBook(notice)}>
                      <BookOpen className="mt-0.5 size-4 shrink-0" />
                      <span className="min-w-0 break-words">{notice.title}</span>
                    </button>
                    {notice.author && <p className="mt-1 pl-6 text-xs text-muted-foreground">{notice.author}</p>}
                    <div className="mt-1 flex items-center justify-between gap-2 pl-6">
                      <time className="text-xs text-muted-foreground" dateTime={notice.created_at}>{new Date(notice.created_at).toLocaleDateString('pt-BR')}</time>
                      {!notice.read_at && (
                        <Button variant="ghost" size="sm" onClick={() => void markRead(notice.id)}>
                          <Check className="size-4" /> Lida
                        </Button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </>
  );
}
