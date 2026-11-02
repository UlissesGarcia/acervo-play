import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { PublicPage, publicPageHead } from "@/components/PublicPage";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { checkoutStatus, registerPaidAccount } from "@/lib/payments.functions";
import { paymentEnvironment } from "@/lib/payment-checkout";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/checkout/success")({ head: () => publicPageHead("Confirmação da assinatura", "Confirmação do pagamento e criação da conta Acervo Play."), component: CheckoutSuccess });

function CheckoutSuccess() {
  const [token, setToken] = useState("");
  const [status, setStatus] = useState<{ paid: boolean; email: string | null; claimed: boolean }>();
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  useEffect(() => {
    const saved = sessionStorage.getItem("acervo-checkout-claim");
    if (!saved) { setError("Não encontramos o pedido neste aparelho. Entre em contato com o suporte com seu comprovante."); return; }
    setToken(saved);
    let alive = true;
    const check = async () => {
      try { const result = await checkoutStatus({ data: { token: saved, environment: paymentEnvironment() } }); if (alive) { setStatus(result); setError(""); } }
      catch (failure) { if (alive) setError(failure instanceof Error ? failure.message : "Falha ao consultar pagamento"); }
    };
    void check();
    const timer = setInterval(() => void check(), 5000);
    return () => { alive = false; clearInterval(timer); };
  }, []);
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (password !== confirm) { setError("As senhas não coincidem"); return; }
    if (!status?.paid || !status.email) return;
    setBusy(true); setError("");
    try {
      await registerPaidAccount({ data: { token, environment: paymentEnvironment(), name, email: status.email, password } });
      const confirmation = await supabase.auth.resend({ type: "signup", email: status.email, options: { emailRedirectTo: `${window.location.origin}/auth` } });
      if (confirmation.error) setError("Conta criada, mas não foi possível enviar a confirmação de e-mail. Use a recuperação de senha na página de acesso.");
      setDone(true); setPassword(""); setConfirm(""); sessionStorage.removeItem("acervo-checkout-claim");
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Não foi possível criar sua conta"); }
    finally { setBusy(false); }
  }
  return <PublicPage title="Sua assinatura" intro="O cadastro é liberado somente quando o pagamento é confirmado.">
    {error && <p role="alert" className="text-destructive">{error}</p>}
    {paymentEnvironment() === "sandbox" && <p className="border bg-secondary p-4">Modo de teste. Nenhuma cobrança real; o teste não libera livros privados.</p>}
    {done || status?.claimed ? <section><h2>Conta criada</h2><p>Confira seu e-mail para confirmar a conta; depois entre com sua senha. Se não receber a mensagem, utilize a recuperação de senha na página de acesso.</p><Button asChild className="mt-5"><Link to="/auth">Entrar no Acervo Play</Link></Button></section> : status?.paid && status.email ?
      <form onSubmit={submit} className="space-y-5">
        <h2>Pagamento confirmado · Crie sua conta</h2>
        <div><Label htmlFor="paid-name">Nome</Label><Input id="paid-name" autoComplete="name" required maxLength={100} value={name} onChange={e => setName(e.target.value)} /></div>
        <div><Label htmlFor="paid-email">E-mail do pagamento</Label><Input id="paid-email" type="email" value={status.email} readOnly /></div>
        <div><Label htmlFor="paid-password">Criar senha</Label><Input id="paid-password" type="password" autoComplete="new-password" required minLength={8} maxLength={128} value={password} onChange={e => setPassword(e.target.value)} /></div>
        <div><Label htmlFor="paid-confirm">Confirmar senha</Label><Input id="paid-confirm" type="password" autoComplete="new-password" required minLength={8} maxLength={128} value={confirm} onChange={e => setConfirm(e.target.value)} /></div>
        <Button disabled={busy}>{busy ? "Criando..." : "Criar minha conta"}</Button>
      </form> : token && <p role="status">Aguardando confirmação do pagamento. A confirmação de Pix pode levar mais tempo; esta página verifica automaticamente.</p>}
  </PublicPage>;
}