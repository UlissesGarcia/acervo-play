import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { CreditCard } from "lucide-react";
import { EmbeddedCheckout, EmbeddedCheckoutProvider } from "@stripe/react-stripe-js";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { beginCheckout } from "@/lib/payments.functions";
import { getStripe, paymentEnvironment } from "@/lib/stripe";

export function CheckoutButton() {
  const [accepted, setAccepted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [clientSecret, setClientSecret] = useState<string | null>(null);

  async function open() {
    setLoading(true);
    setError("");
    try {
      const order = await beginCheckout({ data: { environment: paymentEnvironment() } });
      sessionStorage.setItem("acervo-checkout-claim", order.token);
      setClientSecret(order.clientSecret);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Não foi possível abrir o pagamento");
    } finally {
      setLoading(false);
    }
  }

  if (clientSecret) {
    return (
      <div id="checkout" className="min-h-[320px]">
        <EmbeddedCheckoutProvider stripe={getStripe()} options={{ clientSecret }}>
          <EmbeddedCheckout />
        </EmbeddedCheckoutProvider>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {paymentEnvironment() === "sandbox" && (
        <p className="border border-primary/30 bg-secondary p-3 text-sm">
          Modo de teste: sem cobranças reais. Contas de teste não liberam os livros privados.
        </p>
      )}
      <label className="flex items-start gap-3 text-sm leading-relaxed">
        <Checkbox checked={accepted} onCheckedChange={(value) => setAccepted(value === true)} className="mt-1" />
        <span>
          Aceito os <Link to="/termos" className="underline">termos</Link> e a <Link to="/privacidade" className="underline">privacidade</Link>.
        </span>
      </label>
      <Button className="w-full" disabled={!accepted || loading} onClick={open}>
        <CreditCard className="h-4 w-4" />
        {loading ? "Preparando..." : "Continuar para pagamento"}
      </Button>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
