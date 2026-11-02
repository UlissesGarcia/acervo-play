import { createFileRoute, Link } from "@tanstack/react-router";
import { PublicPage, publicPageHead } from "@/components/PublicPage";

export const Route = createFileRoute("/reembolso")({
  head: () => publicPageHead("Política de reembolso", "Como solicitar reembolso ou ajuda com uma cobrança do Acervo Play."),
  component: RefundPage,
});

function RefundPage() {
  return <PublicPage title="Política de reembolso" intro="Orientações para solicitar ajuda com pagamentos e reembolsos do Acervo Play.">
    <section><h2>Política aplicável</h2><p>Para compras processadas por Paddle, adotamos a <a href="https://www.paddle.com/legal/refund-policy" target="_blank" rel="noopener noreferrer">Política de Reembolso da Paddle</a>, que estabelece os prazos e condições aplicáveis. Consulte também os <a href="https://www.paddle.com/legal/checkout-buyer-terms" target="_blank" rel="noopener noreferrer">Termos do Comprador</a>. Nada nesta página limita os direitos obrigatórios previstos na legislação brasileira, incluindo o direito de arrependimento quando aplicável.</p></section>
    <section><h2>Como solicitar</h2><p>Acesse <a href="https://paddle.net" target="_blank" rel="noopener noreferrer">paddle.net</a> para localizar a compra e solicitar o reembolso ao atendimento da Paddle. Tenha em mãos o e-mail usado na compra e a referência do pedido. Não envie senha ou dados completos de cartão ao suporte.</p><p className="mt-3">Você também pode entrar em contato com o <a href="https://wa.me/551199237265" target="_blank" rel="noopener noreferrer">WhatsApp do Acervo Play</a> para receber orientação, inclusive sobre pagamentos realizados por outros meios. O canal de suporte está disponível mesmo durante a preparação da contratação online.</p></section>
    <section><h2>Cancelamento e reembolso</h2><p>Solicitar cancelamento de uma assinatura e solicitar reembolso são ações distintas. A análise de reembolso segue a política aplicável e os direitos legais. Não prometemos devolução automática apenas pela abertura de uma solicitação. A situação de acesso e cobranças será informada conforme o resultado e as condições da contratação.</p></section>
    <section><h2>Mais informações</h2><p>Consulte os <Link to="/termos">Termos de uso</Link> e a <Link to="/privacidade">Política de privacidade</Link> para informações sobre o serviço e o tratamento dos dados do pedido.</p></section>
  </PublicPage>;
}