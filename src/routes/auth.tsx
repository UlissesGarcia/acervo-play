import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Brand } from "@/components/Brand";
import { Link } from "@tanstack/react-router";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Entrar — Acervo Play" },
      { name: "description", content: "Acesse sua conta do Acervo Play." },
      { property: "og:title", content: "Entrar — Acervo Play" },
      { property: "og:description", content: "Acesse sua biblioteca digital." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [forgot, setForgot] = useState(false);

  
async function submit(e: React.FormEvent) {
  e.preventDefault();
  setLoading(true);

  try {
    if (forgot) {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });

      if (error) throw error;

      toast.success("Se o e-mail estiver cadastrado, você receberá um link para redefinir a senha.");
      setForgot(false);
      return;
    }

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      toast.error("E-mail ou senha inválidos");
      return;
    }

    await navigate({ to: "/biblioteca" });

  } catch (err) {
    console.error("[Acervo Play] Erro na autenticação:", err);
    toast.error("Não foi possível concluir o acesso. Verifique sua conexão e tente novamente.");
  } finally {
    setLoading(false);
  }
}


  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-8 px-5 py-12">
      <Link to="/" aria-label="Acervo Play — Início"><Brand stacked /></Link>
      <p className="font-serif text-lg">Leia. Ouça. Aprenda.</p>
      <form onSubmit={submit} className="w-full max-w-sm space-y-5 rounded-lg border bg-card p-7 shadow-sm">
        <div className="text-center">
          <h1 className="mt-2 text-2xl font-bold">{forgot ? "Recuperar senha" : "Entrar"}</h1>
        </div>
        <div className="space-y-1"><Label>E-mail</Label><Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        {!forgot && <div className="space-y-1"><Label>Senha</Label><Input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} /></div>}
        <Button className="w-full" disabled={loading}>{loading ? "Aguarde..." : forgot ? "Enviar link" : "Entrar"}</Button>
        <Button type="button" variant="ghost" onClick={() => setForgot(!forgot)} className="w-full text-sm text-muted-foreground hover:text-primary">
          {forgot ? "Voltar ao login" : "Esqueci minha senha"}
        </Button>
      </form>
    </div>
  );
}
