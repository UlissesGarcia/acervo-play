# Acervo Play — diagnóstico e plano para Android com Capacitor

## Resumo do diagnóstico

**É possível preparar um aplicativo Android com Capacitor, mas este projeto não é uma SPA estática pronta para copiar para o Android.** Ele depende de um servidor publicado. Além disso, o checkout Stripe de uma assinatura de livros digitais precisa de uma avaliação específica das regras da Google Play antes de entrar no aplicativo distribuído pela loja.

Nenhum código, dependência, configuração Android, banco de dados, autenticação ou Stripe foi alterado nesta análise. Não foi executado um novo build. Foram executados 34 testes existentes em oito arquivos; todos passaram. Esses testes não comprovam funcionamento em Android. Não havia artefatos de build nem registros de build/erro disponíveis neste ambiente para confirmar uma compilação final atual.

## 1. Framework e estrutura encontrados

| Item | Evidência no projeto |
|---|---|
| Framework | TanStack Start `1.168.60`, React `^19.2.0`, TypeScript |
| Navegação | TanStack Router `1.170.41`; rotas em `src/routes/`, árvore gerada em `src/routeTree.gen.ts` |
| Renderização | Aplicação com SSR; documento HTML em `src/routes/__root.tsx`; entrada de servidor em `src/server.ts` |
| Dados | Lovable Cloud, cliente de autenticação/dados e arquivos privados; TanStack Query para consultas |
| Funções do servidor | `createServerFn`, middleware de autenticação e proteção CSRF em `src/start.ts` |
| Pagamentos | Stripe Embedded Checkout, funções de servidor e webhook público assinado |
| Leitor | PDF.js `4.10.38`, marcações, busca, progresso e armazenamento IndexedDB |
| Instalação web | Manifest, `vite-plugin-pwa`, worker de cache e worker separado de notificações |
| Identidade | Componentes Brand e estilos existentes; não precisam ser redesenhados |

## 2. Ferramenta de build e pasta de saída

- O script `build` executa `vite build`.
- **A versão declarada de Vite neste projeto é `8.1.5`**, não Vite 7; a configuração usa `@lovable.dev/vite-tanstack-config` `2.26.5` e Nitro `3.0.260603-beta`.
- `vite.config.ts` mantém os plugins do TanStack, React e Tailwind fornecidos pelo wrapper e adiciona o PWA. O destino de publicação é Cloudflare Worker.
- A implementação instalada do wrapper define, no ambiente Lovable, **`dist/client` para arquivos web** e **`dist/server` para o servidor**, dentro de `dist`.
- Essas pastas não estavam presentes durante a análise. A saída foi determinada pela configuração instalada, não por uma compilação nova. Um build externo pode usar padrões Nitro diferentes se não replicar o ambiente de publicação.
- Não há modo SPA ou prerender da aplicação configurado. **Não foi comprovado um `dist/client/index.html` autônomo.** Capacitor exige um `index.html` final na raiz de seu `webDir`; apontar apenas para `dist` ou `dist/client` não resolve as dependências de servidor.

## 3. Situação do Capacitor

Não existem dependências diretas `@capacitor/core`, `@capacitor/cli` ou `@capacitor/android`, arquivo `capacitor.config.*`, pasta `android/` ou plugin nativo implementado. A referência a `@capacitor/preferences` no lockfile é apenas um peer opcional de outra biblioteca, não uma integração Capacitor.

Existe `src/lib/mobile-narration.ts` e `docs/mobile-narration.md`, mas são um contrato e documentação: não existe serviço Android de áudio, ponte instalada ou narração nativa ativada no leitor.

## 4. Compatibilidade por funcionalidade

| Funcionalidade | Diagnóstico e validação necessária |
|---|---|
| Login por e-mail e senha | Pode funcionar em WebView HTTPS com sessão própria. Validar persistência, renovação do token, logout e bloqueio do perfil. A sessão do navegador não migra automaticamente para o app. Não há login Google implementado na tela atual. |
| Recuperação de senha | Usa `window.location.origin` e fluxo de recuperação web. Hoje pode continuar no site, mas retornar diretamente ao app exige links Android e callbacks específicos; não estão implementados. Não alterar configurações de autenticação nesta etapa. |
| Banco, perfis e arquivos privados | Permanecem no Lovable Cloud. Não migrar dados, alterar políticas nem colocar credenciais privilegiadas no aplicativo. Leituras já autorizadas são reutilizáveis; chamadas de servidor precisam continuar alcançando o serviço publicado. |
| Funções de servidor | SSR, administração, avisos e pagamentos não executam dentro do Android. Com arquivos locais, RPC relativo, origem, CORS/CSRF e envio de Bearer precisam de solução comprovada; não desabilitar proteções para fazê-los funcionar. |
| Stripe e webhooks | Devem permanecer no servidor/site. Tecnicamente, WebView precisa validar iframe, autenticação 3DS e retorno. O token de cadastro pós-pagamento fica em `sessionStorage`; abrir outro navegador ou reiniciar pode perder o contexto. Não afirmar que o fluxo Android funciona antes de testar. |
| Navegação | Reutilizar TanStack Router; testar botão Voltar do Android, recarga, links externos, retorno ao app e rotas protegidas. Não substituir o roteador. |
| Leitura, busca e marcações | PDF.js é compatível em princípio com WebView moderno. Testar worker, livros grandes, seleção por toque, zoom e persistência. Manter PDFs privados. |
| Offline e progresso | IndexedDB é por origem e instalação; dados do navegador não aparecem automaticamente no app. Preservar chaves e isolamento por perfil. Testar quota, armazenamento, abertura sem rede e validade até o menor prazo entre vencimento e sete dias desde validação online. |
| Narração | `speechSynthesis` do navegador não tem funcionamento garantido no WebView Android. Capacitor sozinho não cria TTS nativo ou áudio com tela bloqueada. Preservar fala web e implementar adaptador Android se necessário, com vozes locais e contrato existente. |
| Tela ligada/tela cheia | Wake Lock e Fullscreen web variam no WebView; validar e adicionar ponte nativa somente para Android quando necessário. |
| Notificações | Os avisos internos podem continuar online. Notification/Service Worker web não equivalem a notificações Android. Notificação com app fechado exige integração específica; não está implementada. |
| WhatsApp e links | Validar abertura no aplicativo externo/navegador e retorno, sem permitir navegação arbitrária com acesso à ponte nativa. |

## 5. Impedimentos e decisões antes da versão Google Play

### A. Servidor versus arquivos locais

O caminho usual de produção do Capacitor é empacotar arquivos web locais com `index.html`. Este projeto precisa manter o servidor hospedado.

`server.url: "https://acervoplay.app"` é uma possibilidade técnica de protótipo que preserva a origem web e permite investigar o leitor sem copiar SSR. **A documentação do Capacitor destina essa opção a desenvolvimento/live reload, não a uma configuração recomendada de produção.** Não tratar esse protótipo como versão pronta para publicação. Ele também depende da disponibilidade do site e exige restrição rigorosa da ponte nativa à origem confiável.

Uma versão de produção com interface local exigirá um build móvel separado e integração segura com o servidor publicado. Essa etapa pode exigir adaptações nas fronteiras de servidor/origem que estão fora da autorização atual. Caso sejam necessárias, apresentar o escopo e pedir autorização específica, sem modificar autenticação ou Stripe silenciosamente.

### B. Pagamentos de conteúdo digital na Google Play

A regra geral exige Google Play Billing para assinaturas digitais compradas dentro do aplicativo. **Copiar a página principal e seu checkout Stripe para o app não demonstra conformidade.**

Possibilidades a decidir antes da distribuição:

1. Aplicativo de consumo: entrar e ler uma assinatura adquirida fora do app, mantendo Stripe integralmente no site. Compra e convites para pagamento no aplicativo precisam ser avaliados; não serão ocultados/removidos sem sua autorização.
2. Compra no aplicativo: integrar Play Billing ou um programa alternativo elegível. O Brasil participa de programas de escolha de faturamento, mas inscrição, requisitos, APIs, relatórios e taxas são necessários; não há evidência de inscrição deste projeto.

Como você pediu preservação integral das funções e nenhuma alteração de pagamentos, **a publicação com o checkout atual permanece condicionada a essa decisão**. A aprovação deste plano não autoriza substituir Stripe, introduzir Play Billing ou remover compras do app.

### C. Áudio e aprovação da loja

Não garantir voz ou segundo plano apenas com Capacitor. Para manter todas as funções no Android, a eventual implementação TTS deve respeitar o contrato já existente, acesso por perfil, vozes locais, progresso e ciclo de vida.

Antes do envio, verificar direitos de distribuição dos PDFs e capas, privacidade/Data safety, classificação, acesso para revisão e requisitos de exclusão de conta aplicáveis. Um invólucro simples de site não garante aprovação por qualidade ou funcionalidade.

## 6. Plano de implementação proposto

### Etapa 1 — preparação e prova técnica, depois de aprovação

- Criar uma camada Android separada, sem alterar o build/publicação web existente.
- Configurar nome **Acervo Play** e application ID **`com.ulissesgarcia.acervoplay`**.
- Adicionar Capacitor core, CLI e Android em versões compatíveis e fixadas, sem atualizações gerais do projeto.
- Criar shell mínimo e configuração de desenvolvimento para testar o serviço publicado por HTTPS; não usar configuração de live reload como release final.
- Gerar projeto Android e validar origem permitida, sessão, navegação, Voltar, leitor, links externos e disponibilidade das APIs em aparelho.
- Não gerar compras reais nem criar contas durante os testes sem autorização específica; usar ambiente de teste para qualquer teste de pagamento autorizado.

### Etapa 2 — decisão de produção e compatibilidade

- Demonstrar a arquitetura de interface local e acesso seguro ao servidor; se exigir mudanças fora do escopo atual, apresentar novo plano antes de executá-las.
- Definir com você o fluxo de pagamento permitido na Google Play, mantendo o site Stripe intacto.
- Implementar somente adaptações Android necessárias para preservar recursos, com alternativas web existentes. Áudio nativo, push e mudanças de integração terão escopo próprio quando exigidos.
- Testar sessão após reiniciar, perfis familiares, bloqueio/vencimento, leitura/marcações/busca, offline, voz, tela ligada, notificações e retorno de links. Testes simulados não substituem aparelho físico.

### Etapa 3 — pacote e loja

- Gerar AAB de release em ambiente com Android Studio, JDK e SDK compatíveis; usar o target API exigido pela Play na data do envio (a referência consultada indica API 36 para novos envios a partir de 31/08/2026).
- Configurar assinatura e Play App Signing sob controle do titular; não compartilhar senhas ou chaves no chat.
- Preparar ícone/recursos Android com a marca atual, descrição, política de privacidade, Data safety e credenciais de revisão sob controle do titular.
- Testar versão assinada em aparelho e faixa de testes da Play. Contas pessoais criadas após 13/11/2023 podem exigir 12 testadores por 14 dias; verificar o tipo/data da sua conta.
- Envio e aprovação dependem do Play Console; não estão garantidos por gerar um AAB.

## Arquivos previstos — não criados/modificados agora

| Arquivo ou diretório | Finalidade e condição |
|---|---|
| `mobile/android-app/package.json` e lockfile próprio | Dependências e comandos isolados do projeto móvel |
| `mobile/android-app/capacitor.config.ts` | Nome, identificador, `webDir` e configurações Android; separar desenvolvimento de release |
| `mobile/android-app/www/index.html` | Shell mínimo do protótipo; não é substituto da aplicação local de produção |
| `mobile/android-app/android/` | Projeto Android gerado: Gradle, Manifest, Activity, recursos e assinatura local |
| `mobile/android-app/.gitignore` | Excluir chaves, credenciais, dependências e artefatos gerados |
| `docs/android-capacitor.md` | Instalação, limites, testes, build e publicação |
| `AGENTS.md` e `roadmap.md` | Registrar isolamento móvel e tarefas após autorização |
| `src/lib/android-runtime.ts` (se necessário) | Ponte Android isolada para navegação/links/ciclo de vida, mantendo comportamento web |
| `src/routes/__root.tsx`, `src/router.tsx`, `src/lib/offline-app.ts` (condicionais) | Ativar adaptador somente Android; manter componentes, design e chaves web |
| Leitor, `use-screen-awake.ts`, componentes de notificações e `mobile-narration.ts` (condicionais) | Ajustes por dispositivo apenas depois de testes e definição do escopo |
| `src/test/` e testes do projeto móvel | Regressão web e regras de isolamento/acesso do adaptador |

**Fora do escopo autorizado:** migrações, políticas ou dados do banco, configurações de autenticação, clientes gerados, segredos, configurações Stripe, checkout/webhook existentes, substituição de serviços e redesign. Não editar `src/routeTree.gen.ts` manualmente. Nenhuma dessas mudanças será feita para contornar um bloqueio.

## Referências oficiais

- Capacitor: https://capacitorjs.com/docs/getting-started e https://capacitorjs.com/docs/config
- Uso de servidor remoto: https://capacitorjs.com/docs/guides/live-reload
- Pagamentos Play: https://support.google.com/googleplay/android-developer/answer/10281818
- Faturamento alternativo: https://support.google.com/googleplay/android-developer/answer/13821247
- Target API: https://support.google.com/googleplay/android-developer/answer/11926878
- Assinatura: https://developer.android.com/studio/publish/app-signing
- Testes de contas pessoais: https://support.google.com/googleplay/android-developer/answer/14151465

## Aprovação solicitada

Autorizar a Etapa 1 de preparação isolada e prova técnica. Não autoriza alterações nos serviços existentes nem publicação na loja. As decisões de produção e pagamento serão apresentadas antes das etapas seguintes.