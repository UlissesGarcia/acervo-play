import { BookCover } from "@/components/BookCover";
import { SubscriptionOffer } from "@/components/SubscriptionOffer";
import { publicBookPreviews } from "@/lib/public-book-preview";

export function PublicBookShowcase() {
  return (
    <section aria-labelledby="public-books-title" className="border-b bg-background px-6 py-12 sm:py-16">
      <div className="mx-auto max-w-6xl">
        <p className="text-xs font-semibold uppercase text-primary">Uma amostra do nosso acervo</p>
        <h2 id="public-books-title" className="mt-3 font-serif text-3xl sm:text-4xl">Sua próxima leitura está aqui</h2>
        <p className="mt-4 max-w-2xl leading-relaxed text-muted-foreground">Clássicos, novas ideias e descobertas para o dia a dia. Encontre uma história que combina com você e faça parte do Acervo Play.</p>
        <div className="mt-10 grid gap-x-10 gap-y-10 lg:grid-cols-2">
          {publicBookPreviews.map((book) => (
            <article key={book.id} className="grid grid-cols-[96px_minmax(0,1fr)] items-start gap-5 border-t pt-6 sm:grid-cols-[128px_minmax(0,1fr)] sm:gap-6">
              <BookCover publicUrl={book.coverUrl} path={null} title={book.title} author={book.author} small />
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase text-primary">{book.category}</p>
                <h3 className="mt-2 break-words font-serif text-xl leading-snug sm:text-2xl">{book.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{book.author}</p>
                <p className="mt-4 text-sm leading-relaxed">{book.synopsis}</p>
                <SubscriptionOffer compact label="Assinar para ler" />
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}