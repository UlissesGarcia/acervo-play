import { createFileRoute, Link } from "@tanstack/react-router";
import { BookOpen, CreditCard, Headphones, QrCode } from "lucide-react";
import { PublicPage, publicPageHead } from "@/components/PublicPage";
import { SubscriptionOffer } from "@/components/SubscriptionOffer";
import { formatOfferAmount, subscriptionOffer, subscriptionOfferTotalCents } from "@/lib/subscription-offer";

export const Route = createFileRoute("/precos")({
  head: () => publicPageHead("Preços e assinatura", "Assinatura Acervo Play: R$ 19,90 mensais durante um ano, com leitura digital e vozes do aparelho."),
  component: PricingPage,
});

function PricingPage() {
  return <PublicPage title="Assinatura Acervo Play" intro="Um ano de histórias, leitura digital e novas descobertas.">
    <section className="border-y py-8">
      <p className="text-xs font-semibold uppercase text-primary">Oferta de lançamento · {subscriptionOffer.advertisedDiscountPercent}% OFF</p>
      <p className="mt-4 text-muted-foreground">De <s>{formatOfferAmount(subscriptionOffer.referenceMonthlyAmountCents)}/mês</s> por</p>
      <p className="mt-2 text-4xl font-semibold text-primary">{formatOfferAmount(subscriptionOffer.monthlyAmountCents)}<span className="ml-2 text-base font-normal text-muted-foreground">por mês</span></p>
      <p className="mt-4 text-muted-foreground">Durante {subscriptionOffer.durationMonths} meses · Total de {formatOfferAmount(subscriptionOfferTotalCents())} no primeiro ano.</p>
      <SubscriptionOffer />
      <p className="mt-4 text-sm text-muted-foreground">Pagamentos reais dependem da verificação e aprovação do vendedor. O modo de teste é identificado antes do pagamento.</p>
    </section>
    <section><h2>O que está incluído</h2><ul className="space-y-4"><li className="flex gap-3"><BookOpen className="mt-1 h-5 w-5 shrink-0 text-primary" /><span>Biblioteca de PDFs por categorias, busca dentro dos livros, favoritos, marcações e retomada da leitura.</span></li><li className="flex gap-3"><Headphones className="mt-1 h-5 w-5 shrink-0 text-primary" /><span>Leitura em áudio com as vozes do aparelho, sem créditos de IA. Disponibilidade de vozes depende do dispositivo.</span></li></ul></section>
    <section><h2>Pagamento e criação de conta</h2><ul className="mb-4 space-y-3"><li className="flex items-center gap-3"><CreditCard className="h-5 w-5 text-primary" />Cartão de crédito com cobrança mensal recorrente.</li><li className="flex items-center gap-3"><QrCode className="h-5 w-5 text-primary" />Pix Automático, mediante autorização única.</li></ul><p>Após a confirmação real do pagamento, você poderá informar nome, e-mail e criar sua senha para acessar o acervo. Os meios disponíveis serão exibidos na finalização da compra.</p></section>
    <section><h2>Condições da assinatura</h2><p>Acesso para o titular e até {subscriptionOffer.familyProfiles} perfis familiares individuais. O plano tem compromisso inicial de {subscriptionOffer.durationMonths} meses. Depois do primeiro ano, a assinatura renova automaticamente por {formatOfferAmount(subscriptionOffer.renewalMonthlyAmountCents)} mensais.</p><p className="mt-3">Pedidos de cancelamento durante o compromisso anual passam por análise, sem limitar o direito de arrependimento, o cancelamento ou outros direitos obrigatórios do consumidor. Nesta versão há apenas a oferta promocional, sem troca de plano. Consulte os <Link to="/termos">Termos de uso</Link>, a <Link to="/reembolso">Política de reembolso</Link> e a <Link to="/privacidade">Política de privacidade</Link>.</p></section>
  </PublicPage>;
}