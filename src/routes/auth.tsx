import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { BookOpen } from "lucide-react";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Entrar — Estante" },
      { name: "description", content: "Acesse sua conta da Estante." },
      { property: "og:title", content: "Entrar — Estante" },
      { property: "og:description", content: "Acesse sua biblioteca digital." },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [setup, setSetup] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    if (setup) {
      const { error } = await supabase.auth.signUp({
        email, password, options: { emailRedirectTo: window.location.origin },
      });
      setLoading(false);
      if (error) { toast.error(error.message); return; }
      toast.success("Conta criada! Confirme pelo e-mail e depois entre.");
      setSetup(false);
      return;
    }
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setLoading(false);
    if (error) { toast.error("E-mail ou senha inválidos"); return; }
    navigate({ to: "/biblioteca" });
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-2xl border bg-card p-8 shadow-sm">
        <div className="text-center">
          <BookOpen className="mx-auto h-8 w-8 text-primary" />
          <h1 className="mt-2 text-2xl font-bold">{setup ? "Criar administrador" : "Entrar"}</h1>
        </div>
        <div className="space-y-1"><Label>E-mail</Label><Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <div className="space-y-1"><Label>Senha</Label><Input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} /></div>
        <Button className="w-full" disabled={loading}>{loading ? "Aguarde..." : setup ? "Criar" : "Entrar"}</Button>
        <button type="button" onClick={() => setSetup(!setup)} className="w-full text-xs text-muted-foreground underline">
          {setup ? "Voltar ao login" : "Primeiro acesso do administrador"}
        </button>
      </form>
    </div>
  );
}
