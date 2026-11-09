import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Brand, BrandMark } from "@/components/Brand";
import { BookOpen, Headphones, Bookmark, ArrowRight } from "lucide-react";
import readingHero from "@/assets/reading-hero.jpg";
import { SubscriptionOffer } from "@/components/SubscriptionOffer";
import { PublicFooter } from "@/components/PublicPage";
import { PublicBookShowcase } from "@/components/PublicBookShowcase";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Acervo Play — Leia. Ouça. Aprenda." },
      { name: "description", content: "Seu acervo de livros digitais, leitura em áudio e histórias para levar com você." },
      { property: "og:title", content: "Acervo Play — Leia. Ouça. Aprenda." },
      { property: "og:description", content: "Livros digitais e leitura em áudio para descobrir novas histórias em qualquer tela." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:url", content: "https://acervoplay.app/" },
    ],
    links: [{ rel: "canonical", href: "https://acervoplay.app/" }],
  }),
  component: Index,
});

function Index() {
  return <div className="min-h-screen">
    <header className="border-b bg-background">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-5">
        <Link to="/" aria-label="Acervo Play"><Brand /></Link>
        <Button asChild variant="outline" className="border-primary/30"><Link to="/auth">Entrar <ArrowRight className="h-4 w-4" /></Link></Button>
      </div>
    </header>
    <section className="editorial-hero text-hero-foreground">
      <img src={readingHero} alt="Livros e fones de ouvido sob a luz do sol" width={1536} height={1024} className="hero-photo" />
      <div className="mx-auto flex min-h-[480px] max-w-6xl items-center px-6 py-12 sm:min-h-[550px] sm:px-10">
        <div className="max-w-lg">
          <BrandMark className="mb-5 h-16 w-24 text-hero-foreground" />
          <h1 className="text-5xl font-medium leading-tight sm:text-6xl">Acervo Play</h1>
          <p className="mt-4 font-serif text-xl sm:text-2xl">Leia. Ouça. Aprenda.</p>
          <div className="my-7 h-px w-14 bg-brand-gold" />
          <p className="max-w-xs font-serif text-2xl leading-relaxed sm:text-3xl">Mais do que livros,<br />um universo de possibilidades.</p>
          <SubscriptionOffer />
        </div>
      </div>
    </section>
    <section className="border-b bg-background px-5 py-10 sm:py-12">
      <div className="mx-auto max-w-4xl text-center">
        <p className="text-xs font-semibold uppercase text-primary">Tudo o que você precisa, em um só lugar</p>
        <div className="mt-7 grid grid-cols-3 gap-3 sm:gap-10">
          {[{ icon: BookOpen, title: "Livros digitais", to: "/biblioteca" }, { icon: Headphones, title: "Leitura em áudio", to: "/biblioteca" }, { icon: Bookmark, title: "Minhas coleções", to: "/favoritos" }].map(({ icon: Icon, title, to }) => <Link key={title} to={to} className="group flex flex-col items-center gap-3"><span className="flex h-14 w-14 items-center justify-center rounded-full bg-primary text-primary-foreground transition-transform group-hover:-translate-y-1"><Icon className="h-6 w-6" strokeWidth={1.4} /></span><span className="font-serif text-base sm:text-lg">{title}</span></Link>)}
        </div>
      </div>
    </section>
    <PublicBookShowcase />
    <section className="bg-secondary/50 px-6 py-12 text-center">
      <h2 className="font-serif text-3xl leading-snug">Grandes histórias<br />também se aprendem.</h2>
      <div className="mx-auto my-6 h-px w-12 bg-primary" />
      <p className="text-xs font-medium uppercase text-primary">Acervo Play</p>
    </section>
    <section className="mx-auto max-w-6xl px-6 py-12 sm:py-16">
      <h2 className="font-serif text-3xl">Sua biblioteca digital, no seu ritmo</h2>
      <div className="mt-6 grid gap-8 sm:grid-cols-2">
        <div><h3 className="mb-3 font-serif text-xl">Leia e encontre novas histórias</h3><p className="leading-relaxed text-muted-foreground">Livros em PDF organizados por categorias, com busca por palavras e frases dentro do livro. Guarde seus favoritos, marque trechos e retome a página onde parou com seu perfil individual.</p></div>
        <div><h3 className="mb-3 font-serif text-xl">Ouça com as vozes do aparelho</h3><p className="leading-relaxed text-muted-foreground">Narração por vozes disponíveis no dispositivo, sem créditos de inteligência artificial. Ajuste o ritmo e continue a leitura no computador ou celular. A disponibilidade de vozes varia por aparelho; áudio com a tela bloqueada não é garantido na versão web.</p></div>
      </div>
      <p className="mt-8 leading-relaxed text-muted-foreground">O acesso aos livros é reservado a contas autorizadas. Conheça a oferta de assinatura e as condições de contratação antes de fazer parte da comunidade.</p>
      <Button asChild variant="outline" className="mt-6"><Link to="/precos">Ver preços e assinatura <ArrowRight className="h-4 w-4" /></Link></Button>
    </section>
    <PublicFooter />
  </div>;
}
