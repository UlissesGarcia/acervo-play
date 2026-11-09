# Acervo Play — Android Reader App com Capacitor

## Resumo do diagnóstico

**O Android será exclusivamente um aplicativo de consumo para assinantes, com login e senha como primeira tela.** Não incluirá página comercial, planos, preços, checkout, Stripe nem links ou botões para pagamentos externos. O site comercial e seus pagamentos continuam intactos fora do aplicativo.

Esta decisão simplifica pagamentos e revisão da loja, mas não transforma o projeto em uma SPA estática: o aplicativo continua dependendo do servidor publicado para validar identidade, assinatura, permissões e acesso aos arquivos privados.

Nenhum código de aplicação, dependência, configuração Android, banco de dados, autenticação ou Stripe foi alterado nesta análise; apenas o plano e registros de requisitos foram atualizados. Não foi executado um novo build. Na análise anterior, 34 testes existentes em oito arquivos passaram; isso não comprova funcionamento em Android. Não havia artefatos de build nem registros de build/erro disponíveis naquele ambiente para confirmar uma compilação final atual.

## Arquitetura Reader App aprovada como direção

```text
Android: login → validação no servidor → biblioteca → leitor e recursos existentes
Web: página comercial → Stripe → cadastro → biblioteca (sem alterações)
Ambos: mesmos usuários, permissões, livros privados e progresso no Lovable Cloud
```

- Cada início do aplicativo apresenta login/senha; pode reutilizar armazenamento seguro da sessão, mas não navegar automaticamente à biblioteca antes da ação de entrada. Sem cadastro comercial no Android.
- Após entrar, disponibilizar conteúdo e recursos já implementados, respeitando as permissões de cada perfil.
- Bloqueio ou vencimento apresentam estado neutro de acesso indisponível, sem oferta, preço ou instrução/link para comprar fora do app.
- Navegação Android limitada às telas de consumo e utilitários estritamente necessários. URLs comerciais não serão carregadas nem abertas externamente pelo app, inclusive por links diretos, logo, menu, notificações ou botão Voltar.
- Exclusão do comércio será específica da distribuição Android, não remoção de componentes, rotas, oferta ou Stripe do site.

### Recursos confirmados e limites do acervo atual

Foram encontrados biblioteca, leitor PDF, narração por vozes do aparelho, favoritos, Meus livros, busca, marcações, progresso, mudança de senha e permissões por perfil. **Não foi encontrado um módulo de cursos nem um catálogo separado de audiolivros**; o áudio atual é narração do texto dos livros. Também não há tela autônoma de troca/gestão de perfis para leitores: preservar logins e permissões individuais existentes, sem apresentar funções novas como prontas. Cursos ou catálogo de áudio separado exigiriam pedido e plano próprios.

## O que fica mais simples

- Não incluir SDK Stripe, formulário de pagamento, retorno de checkout, token de compra ou cadastro pós-pagamento no bundle Android.
- Não integrar Play Billing nem programas alternativos para este fluxo sem compras dentro do app.
- Não adaptar 3DS, webhooks ou preços para Android; permanecem exclusivamente no serviço web existente.
- Não migrar contas, dados, PDFs, permissões ou serviços; reutilizar os já existentes.
- Menos rotas e links Android, com login como entrada única e nenhuma dependência da página principal comercial.

## O que ainda precisa ser resolvido

Build local compatível com Capacitor, chamadas seguras ao servidor, persistência de sessão, recuperação de senha, botão Voltar/links, validade offline, PDF.js no WebView, voz local, notificações, tela cheia/tela ligada, compilação assinada e revisão da Google Play. A eliminação do checkout não resolve essas compatibilidades.

## Integração com a infraestrutura existente — diagnóstico de 9/11/2026

**Viável, sem duplicar banco, usuários ou autenticação. Ainda não implementada nem validada em Android.** Foram examinados o código e, por consultas somente de leitura, a função de acesso, a criação de perfis e as políticas atualmente instaladas no Lovable Cloud. Nenhum dado, usuário, política, configuração de autenticação, checkout ou webhook foi alterado. Não houve build ou teste em aparelho nesta revisão.

### O que já pode ser reutilizado

| Requisito | Situação confirmada |
|---|---|
| Mesmas contas e senhas | Login existente por e-mail/senha. Android autenticará no mesmo serviço, mantendo o mesmo identificador de usuário; não haverá cadastro móvel ou migração de contas. A sessão do navegador não é transferida ao aplicativo. |
| Perfis autorizados | `profiles` mantém identidade e vínculo familiar por `owner_id`. As políticas permitem consultar o próprio perfil e, ao titular, seus familiares. Cada familiar continua usando seu login individual; não há troca automática para a identidade de outro familiar. |
| Assinatura e bloqueios | `has_access` executa no banco: administrador tem acesso; demais perfis exigem perfil e titular ativos e vencimento do titular no futuro. Não inferir acesso pelo plano ou pelo token salvo no aparelho. |
| Biblioteca e arquivos | Livros, categorias e emissão de URLs de PDFs/capas privados exigem acesso autorizado. O leitor utiliza URLs assinadas de PDF por uma hora; manter o bucket privado e a mesma sessão autorizada. |
| Dados pessoais de leitura | `favorites`, `book_highlights` e `reading_progress` já persistem por usuário/livro no mesmo banco. Android deverá ler e gravar essas mesmas linhas, sem copiar para outra estrutura. |
| Pagamentos | O Android consultará o direito de acesso registrado no servidor. Não consultará Stripe, não incluirá seu SDK, checkout ou credenciais. O checkout web, os webhooks e suas atualizações de assinatura ficam intactos. |

**Evidências principais:** `src/lib/session.ts` (`getMe`), `src/lib/notifications.functions.ts` (`getSubscriptionNotice` autenticada), `src/routes/_authenticated/route.tsx`, `src/start.ts`, `src/routes/_authenticated/livro.$id.tsx`, `src/components/ReaderHighlights.tsx`, `src/lib/reader-cache.ts` e políticas instaladas das tabelas e arquivos privados. A função atual `handle_new_user` atribui apenas o papel comum de usuário; não promove administrador pela criação de conta.

### Ajustes necessários, somente após autorização

1. **Cliente Android isolado.** Criar o build local Reader com Capacitor, login como entrada e apenas telas de consumo. Reutilizar identidade visual e recursos sem importar a árvore comercial ou Stripe. Manter build e publicação web inalterados.
2. **Conexão autenticada ao servidor publicado.** O cliente de dados pode utilizar a sessão existente com as mesmas políticas. Já as funções TanStack pressupõem o servidor da aplicação: não funcionam simplesmente copiando arquivos para o Android. Provar transporte suportado, Bearer, origem e proteção CSRF. Não chamar manualmente URLs internas de RPC, aceitar qualquer origem ou desativar segurança. Se for necessária uma interface HTTP específica, apresentar seu escopo e obter autorização antes de adicioná-la; ela usará a mesma autenticação, regras e banco, não um segundo serviço de contas.
3. **Sessão própria do aplicativo.** Integrar login/renovação/logout ao mesmo serviço, com armazenamento privado adequado ao Android, sem salvar a senha. A primeira tela será login; persistência de sessão não deve criar entrada silenciosa que ignore essa decisão. Isolar cache e consultas por identidade e não expor dados de outro perfil ao sair ou entrar novamente. Não editar clientes gerados da integração.
4. **Estado de acesso confirmado no servidor.** Reutilizar `has_access` e a lógica de titular/familiar de `getSubscriptionNotice`; esta última é uma consulta de aviso de vencimento, não um contrato completo de autorização (inclusive administradores não recebem aviso). Preparar consulta autenticada mínima com identidade/perfil permitido, acesso e validade, sem dados de pagamento. Verificar ao entrar, voltar ao primeiro plano, reconectar e antes de obter novos arquivos; negar acesso diante de erro de validação online. Não aceitar IDs de usuário/titular enviados pelo cliente como prova de autorização.
5. **Sincronização entre dispositivos.** Reutilizar as tabelas atuais e invalidar/recarregar consultas após alterações e retorno ao aplicativo. Progresso já compara datas locais/remotas, mas precisa tratar falhas e conflitos de gravação; a página e o trecho de áudio são remotos, enquanto o deslocamento exato por caractere e preferências de voz permanecem locais. Favoritos e marcações não possuem fila offline hoje. Planejar fila durável por perfil com repetição segura, exclusões e resolução de conflitos, sem escrever no banco nesta análise. Para progresso, preservar a posição salva mais recentemente, não simplesmente a maior página, pois o leitor pode voltar páginas. Para dados locais que não cabem no esquema atual, manter o limite documentado ou solicitar aprovação específica; não adicionar colunas silenciosamente.
6. **Arquivos privados e offline.** Downloads só após acesso confirmado; cache Android é separado do navegador e não um segundo banco de usuários. Preservar prazo máximo existente: menor entre vencimento e sete dias da validação online. O guard atual depende de validação online, portanto entrada offline de sessão previamente autorizada precisa de adaptação controlada; primeiro login não funciona offline. Bloqueios online devem ser respeitados ao revalidar. Não prometer bloqueio instantâneo sem rede: arquivos já baixados ou URLs já emitidas não são revogados automaticamente. Avaliar proteção e limpeza do cache Android sem apagar cache web existente.
7. **Recuperação de senha e navegação.** Preparar retorno seguro ao aplicativo ou utilitário sem comércio. O fluxo atual usa a origem web; eventual mudança de configuração de autenticação exigirá autorização específica. Testar Voltar, links diretos, notificações, logo e suporte para não abrir pagamentos ou páginas comerciais.

**Diferença importante nas políticas atuais:** favoritos e progresso exigem propriedade do usuário, mas não exigem assinatura ativa; livros, PDFs e marcações exigem acesso. Isso não torna os PDFs públicos. Preservar essas políticas e verificar acesso nas operações do Reader; não afirmar que todas as tabelas possuem a mesma regra de assinatura. Eventual endurecimento das políticas será um pedido separado, nunca uma alteração implícita desta integração.

### Plano de validação antes de considerar a integração pronta

- Login com conta já existente, sem criação de usuário; perfil e biblioteca corretos no Android.
- Titular e familiar autorizados; bloqueio do titular restringe familiar; vencimento e bloqueio retornam estado neutro sem oferta comercial. Não bloquear contas reais para testes sem autorização: usar testes isolados e contas de revisão autorizadas.
- Favoritar, marcar e mudar a página em um dispositivo; confirmar leitura do mesmo estado no outro, inclusive remoção de marcação/favorito e reconexão após falha.
- Expiração/renovação da sessão, logout e separação dos dados entre perfis; nenhuma credencial privilegiada ou Stripe no pacote Android.
- PDF privado não acessível sem autorização; testar cache vencido, reconexão e limites de URLs assinadas sem relaxar políticas.
- Regressão do site, sem compra real ou alteração de checkout/webhook. Testes web não substituem validação final em Android físico.

### Arquivos adicionais previstos para esta integração

Além do pacote móvel listado adiante, prever adaptadores de autenticação, acesso e sincronização em `mobile/android-app/src/`; testes específicos nesse pacote e documentação em `docs/android-capacitor.md`. Reutilização de lógica pode exigir extração controlada de partes do leitor e de `src/lib/reader-cache.ts`, sem mudar o comportamento web. Um contrato completo de acesso pode exigir novo módulo autenticado de servidor ao lado de `src/lib/notifications.functions.ts`; seu transporte remoto será definido na prova técnica. Se exigir endpoints ou ajustes em `src/start.ts`, apresentar a necessidade antes de implementar, preservando o middleware atual. **Não estão previstos migrations, alteração de dados/políticas, checkout, webhooks, configurações Stripe ou troca do serviço de autenticação.**

**Decisão solicitada:** autorizar a preparação isolada e prova da conexão Android ao serviço existente, incluindo o contrato autenticado mínimo de acesso quando seu transporte for confirmado. A sincronização offline completa e compatibilidade nativa continuam etapas seguintes do mesmo plano, sem mudanças proibidas ou publicação automática.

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
| Funções de servidor | SSR e validações não executam dentro do Android. Com arquivos locais, RPC relativo, origem, CORS/CSRF e envio de Bearer precisam de solução comprovada; não desabilitar proteções para fazê-los funcionar. Verificar acesso online no servidor e preservar prazo offline existente, sem simular assinatura ativa. |
| Stripe e webhooks | Exclusivamente no site/servidor existente; nenhum checkout, preço, SDK Stripe, cadastro pós-pagamento ou link de compra no Android. Não precisam de adaptação móvel. |
| Navegação | Reutilizar TanStack Router; testar botão Voltar do Android, recarga, links externos, retorno ao app e rotas protegidas. Não substituir o roteador. |
| Leitura, busca e marcações | PDF.js é compatível em princípio com WebView moderno. Testar worker, livros grandes, seleção por toque, zoom e persistência. Manter PDFs privados. |
| Offline e progresso | IndexedDB é por origem e instalação; dados do navegador não aparecem automaticamente no app. Preservar chaves e isolamento por perfil. Testar quota, armazenamento, abertura sem rede e validade até o menor prazo entre vencimento e sete dias desde validação online. |
| Narração | `speechSynthesis` do navegador não tem funcionamento garantido no WebView Android. Capacitor sozinho não cria TTS nativo ou áudio com tela bloqueada. Preservar fala web e implementar adaptador Android se necessário, com vozes locais e contrato existente. |
| Tela ligada/tela cheia | Wake Lock e Fullscreen web variam no WebView; validar e adicionar ponte nativa somente para Android quando necessário. |
| Notificações | Os avisos internos podem continuar online. Notification/Service Worker web não equivalem a notificações Android. Notificação com app fechado exige integração específica; não está implementada. |
| WhatsApp e links | Auditar suporte e sugestões para que não direcionem a compras. Links comerciais bloqueados; apenas destinos necessários e permitidos podem abrir externamente, sem acesso à ponte nativa. Não carregar o site comercial como forma de recuperação ou suporte. |

**Pontos concretos a adaptar:** o logo de `/auth` hoje leva a `/`; o rodapé público inclui `/precos`; páginas legais usam o shell comercial; o botão global WhatsApp e “Sugira um livro” abrem destinos externos. O Reader App precisa de versões de navegação/utilitários sem comércio, preservando essas versões web. O painel administrativo não é uma tela de consumo: permanece disponível no site, com as mesmas permissões, sem entrar no bundle Reader.

**Atenção ao offline:** o guard atual em `src/routes/_authenticated/route.tsx` chama `getUser()` online. Não basta copiar o cache de PDFs para garantir entrada sem internet. A versão Android precisa permitir somente leitura previamente autorizada dentro da validade já existente, sem login inicial novo offline ou ampliação de permissões; validar expiração e identidade antes de abrir o cache. Não enfraquecer a validação no servidor para contornar essa limitação.

## 5. Impedimentos e decisões antes da versão Google Play

### A. Servidor versus arquivos locais

O caminho usual de produção do Capacitor é empacotar arquivos web locais com `index.html`. Este projeto precisa manter o servidor hospedado.

`server.url: "https://acervoplay.app"` é uma possibilidade técnica de protótipo que preserva a origem web e permite investigar o leitor sem copiar SSR. **A documentação do Capacitor destina essa opção a desenvolvimento/live reload, não a uma configuração recomendada de produção.** Não tratar esse protótipo como versão pronta para publicação. Ele também depende da disponibilidade do site e exige restrição rigorosa da ponte nativa à origem confiável.

Uma versão de produção com interface local exigirá um build móvel separado, com entrada própria de login e somente telas de consumo, e integração segura com o servidor publicado. A lista de rotas e o bundle móvel não devem importar a árvore completa da web, pois ela inclui comércio e pagamentos. Reutilizar componentes de leitura e estilos não significa importar toda a aplicação web.

Primeiro validar um cliente TanStack móvel separado e os mecanismos suportados de chamada ao servidor. Se a arquitetura exigir adaptações de servidor, origem ou configuração de autenticação, parar e apresentar escopo específico: não contornar CORS/CSRF, inventar chamadas HTTP a RPC interno nem alterar configurações sob a autorização atual. `webDir` só será definido após obter `index.html` e assets locais comprovadamente funcionais. `server.url` não é o atalho de release deste plano.

### B. Consumo de conteúdo na Google Play

A direção escolhida é aplicativo somente para consumir conteúdo já adquirido fora do app. Isso elimina a necessidade de incluir Stripe ou Play Billing neste fluxo, desde que não existam compras, chamadas comerciais nem direcionamento para pagamento externo dentro da distribuição Android.

Auditar toda a navegação, não apenas esconder um botão: login/logo, cabeçalho, menu, notificações, avisos de acesso, páginas legais e suporte podem levar indiretamente à página comercial. Bloquear rotas de comércio e retirar esses caminhos somente na experiência Android. Não sugerir ao assinante bloqueado que pague pelo WhatsApp ou pelo site.

Essa estratégia é compatível em princípio com a categoria de aplicativo de consumo prevista na política; **não garante aprovação**. A revisão depende da experiência final, políticas vigentes, direitos de conteúdo e declarações da loja. O site e os pagamentos Stripe não mudam.

### C. Áudio e aprovação da loja

Não garantir voz ou segundo plano apenas com Capacitor. Para manter todas as funções no Android, a eventual implementação TTS deve respeitar o contrato já existente, acesso por perfil, vozes locais, progresso e ciclo de vida.

Antes do envio, verificar direitos de distribuição dos PDFs e capas, privacidade/Data safety, classificação, acesso para revisão e requisitos de exclusão de conta aplicáveis. Um invólucro simples de site não garante aprovação por qualidade ou funcionalidade.

## 6. Plano de implementação proposto

### Etapa 1 — preparação e prova técnica, depois de aprovação

- Criar uma camada Android separada, sem alterar o build/publicação web existente.
- Configurar nome **Acervo Play** e application ID **`com.ulissesgarcia.acervoplay`**.
- Adicionar Capacitor core, CLI e Android em versões compatíveis e fixadas, sem atualizações gerais do projeto.
- Criar entrada móvel de login e lista explícita de rotas de consumo, mantendo identidade e telas existentes sem carregar landing page. Implementar restrição de navegação também para links diretos e retornos.
- Rotas de consumo previstas: `/biblioteca`, `/favoritos`, `/meus-livros` e `/livro/:id`; utilitários de login/recuperação/privacidade sem rodapé comercial. `/`, `/precos`, checkout e `/admin` não fazem parte da distribuição Reader. Links diretos a livros não pulam a tela inicial de login.
- Provar um build móvel local sem importar Stripe, oferta ou árvore comercial; configuração de desenvolvimento remota, se necessária à investigação, fica fora do release e não carrega a página comercial.
- Validar chamadas autenticadas ao servidor publicado antes de avançar. Se exigirem mudanças proibidas, documentar bloqueio e pedir autorização específica.
- Gerar projeto Android e validar origem permitida, sessão, login, Voltar, leitor e disponibilidade das APIs em aparelho. Não fazer compras; testar login com contas existentes autorizadas.

### Etapa 2 — preservação dos recursos e compatibilidade Android

- Demonstrar a arquitetura de interface local e acesso seguro ao servidor; se exigir mudanças fora do escopo atual, apresentar novo plano antes de executá-las.
- Confirmar ausência de comércio em todos os caminhos Android e ausência de Stripe no bundle. Recuperação de senha e informações de privacidade devem ter caminhos sem navegação comercial; se exigirem nova configuração de autenticação, pedir autorização antes.
- Implementar somente adaptações Android necessárias para preservar recursos, com alternativas web existentes. Áudio nativo, push e mudanças de integração terão escopo próprio quando exigidos.
- Preservar biblioteca, favoritos, Meus livros, busca, marcações, progresso, perfis e demais recursos realmente implementados. Identificar rótulos de audiolivros/cursos que não correspondam a módulos prontos; não criar novos serviços ou prometer funções inexistentes como parte da conversão.
- Testar sessão após reiniciar, perfis familiares, bloqueio/vencimento sem venda, leitura/marcações/busca, offline e expiração da validação, voz, tela ligada, notificações e retorno de links. Testes simulados não substituem aparelho físico.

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
| `mobile/android-app/index.html`, `src/` e `vite.config.ts` | Entrada e build móvel separados com TanStack, login, rotas de consumo e mesmos estilos; `webDir` aponta para saída comprovada desse build |
| `mobile/android-app/android/` | Projeto Android gerado: Gradle, Manifest, Activity, recursos e assinatura local |
| `mobile/android-app/.gitignore` | Excluir chaves, credenciais, dependências e artefatos gerados |
| `docs/android-capacitor.md` | Instalação, limites, testes, build e publicação |
| `AGENTS.md` e `roadmap.md` | Registrar isolamento móvel e tarefas após autorização |
| `src/lib/android-runtime.ts` (se necessário) | Ponte Android isolada para navegação/links/ciclo de vida, mantendo comportamento web |
| Adaptadores móveis de login, cabeçalho, avisos e informações de privacidade | Evitar ligações ao comércio, mantendo componentes web intactos; criar dentro da camada móvel preferencialmente |
| `src/routes/__root.tsx`, `src/router.tsx`, `src/lib/offline-app.ts` (condicionais) | Ativar adaptador somente Android; manter componentes, design e chaves web |
| Leitor, `use-screen-awake.ts`, componentes de notificações e `mobile-narration.ts` (condicionais) | Ajustes por dispositivo apenas depois de testes e definição do escopo |
| `src/test/` e testes do projeto móvel | Regressão web; login inicial, rotas de consumo, bloqueio de URLs comerciais e validação de acesso/progresso |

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

Autorizar a Etapa 1 de preparação isolada e prova técnica do Reader App. Não autoriza alterações nos serviços existentes, checkout web ou configurações de autenticação, nem publicação na loja. Qualquer necessidade fora do escopo será apresentada antes de executar. O plano aguarda sua autorização.