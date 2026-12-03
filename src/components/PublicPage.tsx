import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Brand } from "@/components/Brand";
import { Button } from "@/components/ui/button";

export function PublicFooter() {
  return <footer className="border-t px-6 py-8 text-sm text-muted-foreground">
    <div className="mx-auto flex max-w-6xl flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <p>Acervo Play · Leia. Ouça. Aprenda.</p>
      <nav aria-label="Informações públicas" className="flex flex-wrap gap-x-6 gap-y-3">
        <Link to="/precos">Preços</Link><Link to="/termos">Termos de uso</Link><Link to="/privacidade">Privacidade</Link><Link to="/reembolso">Reembolso</Link><Link to="/exclusao-de-conta">Exclusão de conta</Link>
      </nav>
    </div>
  </footer>;
}

export function PublicPage({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  return <div className="flex min-h-screen flex-col">
    <header className="border-b"><div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-5">
      <Link to="/" aria-label="Acervo Play — Início"><Brand /></Link>
      <Button asChild variant="outline"><Link to="/auth">Entrar</Link></Button>
    </div></header>
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-12 sm:py-16">
      <p className="mb-3 text-xs font-semibold uppercase text-primary">Acervo Play</p>
      <h1 className="font-serif text-4xl leading-tight">{title}</h1>
      <p className="mt-4 text-base leading-relaxed text-muted-foreground">{intro}</p>
      <div className="mt-10 space-y-8 [&_h2]:mb-3 [&_h2]:font-serif [&_h2]:text-2xl [&_p]:leading-relaxed [&_a]:underline [&_a]:underline-offset-4">{children}</div>
    </main>
    <PublicFooter />
  </div>;
}

export function publicPageHead(title: string, description: string) {
  return { meta: [
    { title: `${title} — Acervo Play` }, { name: "description", content: description },
    { property: "og:title", content: `${title} — Acervo Play` }, { property: "og:description", content: description },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] };
}