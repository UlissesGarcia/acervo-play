# Acervo Play — preparação Android Reader

## O que foi preparado

`mobile/android-app` é um cliente TanStack Start separado, com Capacitor 8.6.0 e interface de login/biblioteca sem comércio. O site e suas dependências, usuários, tabelas, políticas e pagamentos não foram modificados. A conexão pública é a mesma utilizada pela web; não há segredos de serviço ou Stripe no cliente Android.

O login usa o mesmo serviço de autenticação e `has_access` é consultada no banco com a sessão do usuário. Livros e categorias continuam sujeitos às políticas atuais. As capas são privadas e usam URLs assinadas. O estágio atual **não é um aplicativo completo ou pacote pronto para a loja**: a biblioteca ainda não abre o leitor, favoritos e marcações não possuem interface móvel, e não há projeto Android gerado.

Validação desta preparação: 13 testes das regras móveis e 15 testes existentes de acesso, cache, marcações e segurança de pagamento passaram. No navegador em 360×591, a tela inicial exibiu login com a marca existente, sem links comerciais ou excesso horizontal; acessar `/biblioteca` sem sessão voltou ao login e não gerou erro de execução. Isso comprova apenas a entrada pública no navegador, não login real, sincronização ou Android físico.

## Preparação local

Na pasta `mobile/android-app`:

1. `bun install`
2. `bun run test`
3. `bun run dev` para conferir o cliente em localhost:8081.
4. Em ambiente externo de desenvolvimento, `bun run build` e confirmar que `dist/client/index.html` e seus assets foram gerados. Não apontar Capacitor ao build SSR do site.
5. Somente após essa confirmação, `bun run android:add`, `bun run android:sync` e `bun run android:open`.

O `webDir` é o destino esperado do SPA móvel, não um artefato confirmado nesta entrega. `server.url` não foi configurado para release. O projeto Android e a compilação AAB precisam de Android Studio, SDK/JDK compatíveis e validação em aparelho; esses recursos não estão disponíveis neste ambiente.

## Limites e segurança desta etapa

- Sessão somente em memória: o aplicativo pede login ao iniciar, não persiste senha ou tokens no disco. Persistência nativa segura e entrada offline exigem adaptador específico antes de serem disponibilizadas.
- Primeiro login e consulta de acesso exigem rede. Falhas não autorizam acesso. Os dados de biblioteca são recarregados no retorno ao primeiro plano e reconexão.
- Não há cadastro, preços, checkout, Stripe, administração ou links comerciais na árvore móvel.
- A chamada `has_access` verifica acesso no banco, mas não retorna o vencimento do titular familiar. A consulta completa de validade requer ligação autenticada ao servidor publicado.
- As funções TanStack web não são chamadas por URLs internas a partir do cliente Android. Uma interface de servidor para o cliente local, se necessária, deve ser autorizada especificamente; não desativar CSRF ou alterar webhooks.
- Arquivos cacheados na web não são transferidos para o aplicativo. Sincronização persistente offline e conflitos de progresso permanecem pendentes. Deslocamento de áudio por caractere é local no esquema existente.
- Narração nativa, notificações Android e funcionamento com tela bloqueada não foram implementados por instalar Capacitor.

## Bloqueios para continuar

1. Validar login com uma conta existente autorizada. A sessão automática do solicitante não pôde ser obtida; o titular precisa entrar na prévia ou indicar a conta para autorização de teste. Não criar conta de teste ou mudar usuários reais.
2. Autorizar, em escopo separado, caso necessário, a interface autenticada de acesso/validade entre o cliente local e o servidor publicado. A função web atual não é uma API externa estável.
3. Confirmar build estático móvel e preparar SDK/JDK Android para gerar projeto/pacote. Não declarar teste Android a partir de teste de navegador.
4. Integrar o leitor e a sincronização nas etapas seguintes, preservando o site e as regras existentes; acesso offline somente após contrato completo de validade e identidade.