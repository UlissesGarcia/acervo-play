import { createFileRoute, Link } from "@tanstack/react-router";
import { PublicPage, publicPageHead } from "@/components/PublicPage";

export const Route = createFileRoute("/reembolso")({
  head: () => publicPageHead("Política de reembolso", "Como solicitar reembolso ou ajuda com uma cobrança do Acervo Play."),
  component: RefundPage,
});

function RefundPage() {
  return <PublicPage title="Política de reembolso" intro="Orientações para solicitar ajuda com pagamentos e reembolsos do Acervo Play.">
    <section><h2>Política aplicável</h2><p>Os pagamentos são processados pelo Stripe. Pedidos de reembolso seguem os prazos e condições da legislação brasileira, incluindo o direito de arrependimento de até 7 dias em compras online, contado da contratação, quando aplicável.</p></section>
    <section><h2>Como solicitar</h2><p>Entre em contato com o <a href="https://wa.me/5511992372652" target="_blank" rel="noopener noreferrer">WhatsApp do Acervo Play</a> informando o e-mail usado na compra e a referência do pedido. Não envie senha ou dados completos de cartão ao suporte.</p></section>
    <section><h2>Mais informações</h2><p>Consulte os <Link to="/termos">Termos de uso</Link> e a <Link to="/privacidade">Política de privacidade</Link> para informações sobre o serviço e o tratamento dos dados do pedido.</p></section>
  </PublicPage>;
}