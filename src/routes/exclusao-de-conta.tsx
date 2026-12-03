import { createFileRoute } from "@tanstack/react-router";
import { PublicPage, publicPageHead } from "@/components/PublicPage";

export const Route = createFileRoute("/exclusao-de-conta")({
  head: () => publicPageHead("Solicitação de exclusão de conta", "Saiba como solicitar a exclusão da sua conta e dos dados pessoais associados ao Acervo Play."),
  component: AccountDeletionPage,
});

function AccountDeletionPage() {
  return <PublicPage title="Solicitação de exclusão de conta" intro="Você pode solicitar a exclusão da sua conta do Acervo Play e dos dados pessoais associados a ela. O pedido é feito diretamente ao nosso suporte.">
    <section>
      <h2>Como solicitar</h2>
      <p>Para iniciar a solicitação, entre em contato pelo <a href="https://wa.me/5511992372652?text=Ol%C3%A1%2C%20quero%20solicitar%20a%20exclus%C3%A3o%20da%20minha%20conta%20do%20Acervo%20Play." target="_blank" rel="noopener noreferrer">WhatsApp oficial do Acervo Play</a>.</p>
      <p className="mt-3">Informe o endereço de e-mail utilizado na sua conta e escreva que deseja solicitar a exclusão. Não envie sua senha nem dados completos de cartão. Poderemos pedir informações adicionais razoáveis para confirmar sua identidade e proteger sua conta.</p>
    </section>
    <section>
      <h2>Prazo e processamento</h2>
      <p>Após a confirmação da identidade e do recebimento do pedido, nossa equipe dará andamento à exclusão da conta e dos dados pessoais associados que não precisem ser mantidos por obrigação legal ou outra hipótese autorizada pela legislação. Se houver alguma informação que precise ser conservada, ela será restrita ao cumprimento da finalidade legal aplicável.</p>
      <p className="mt-3">O suporte informará caso sejam necessárias informações adicionais ou caso exista algum impedimento legal específico à exclusão integral.</p>
    </section>
    <section>
      <h2>O que acontece com seus dados</h2>
      <p>A exclusão abrangerá os dados de cadastro e os dados associados ao uso da plataforma que possam ser eliminados, como perfil, favoritos, progresso de leitura e marcações. Cópias técnicas de segurança poderão permanecer pelo período necessário aos ciclos de retenção e proteção dos sistemas, sem uso para a operação normal da conta.</p>
      <p className="mt-3">Determinados registros poderão ser mantidos pelo prazo exigido por lei ou para o exercício regular de direitos, conforme descrito na <a href="/privacidade">Política de privacidade</a>.</p>
    </section>
    <section>
      <h2>Assinaturas e pagamentos</h2>
      <p>A solicitação de exclusão da conta não deve ser considerada, por si só, confirmação de cancelamento de uma assinatura ou cobrança recorrente. Se você também deseja cancelar uma assinatura, informe isso expressamente no mesmo contato com o suporte para receber orientação sobre o procedimento aplicável. Dados de transações poderão ser mantidos quando necessário para cumprir obrigações legais.</p>
    </section>
    <section>
      <h2>Contato</h2>
      <p>Canal para solicitações e dúvidas: <a href="https://wa.me/5511992372652" target="_blank" rel="noopener noreferrer">WhatsApp do Acervo Play</a>.</p>
    </section>
  </PublicPage>;
}
