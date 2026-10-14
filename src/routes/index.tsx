import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { BookOpen, Users, Smartphone } from "lucide-react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Estante — Sua biblioteca digital" },
      { name: "description", content: "Leia livros em PDF no computador, Android e iPhone. Planos mensal e anual com até 3 perfis familiares." },
      { property: "og:title", content: "Estante — Sua biblioteca digital" },
      { property: "og:description", content: "Leia livros em PDF em qualquer dispositivo, com perfis para a família." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <div className="min-h-screen">
      <section className="bg-hero px-6 py-20 text-primary-foreground">
        <div className="mx-auto max-w-3xl text-center">
          <BookOpen className="mx-auto h-12 w-12 text-accent" />
          <h1 className="mt-6 text-4xl font-bold md:text-6xl">Estante</h1>
          <p className="mt-4 text-lg opacity-90">Sua biblioteca digital, em qualquer tela.</p>
          <Button asChild size="lg" variant="secondary" className="mt-8">
            <Link to="/auth">Entrar</Link>
          </Button>
        </div>
      </section>
      <section className="mx-auto grid max-w-4xl gap-6 px-6 py-16 md:grid-cols-3">
        {[
          { icon: BookOpen, t: "Vários livros", d: "Organizados por categorias." },
          { icon: Users, t: "Família", d: "Até 3 perfis extras por conta." },
          { icon: Smartphone, t: "Em todo lugar", d: "Computador, Android e iPhone — instale como app." },
        ].map((f) => (
          <div key={f.t} className="rounded-xl border bg-card p-6">
            <f.icon className="h-6 w-6 text-primary" />
            <h3 className="mt-3 text-xl font-semibold">{f.t}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{f.d}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
