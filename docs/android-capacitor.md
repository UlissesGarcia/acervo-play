# Acervo Play — preparação Android Reader

## O que foi preparado

`mobile/android-app` é um cliente TanStack Start separado, com Capacitor 8.6.0 e interface de login/biblioteca sem comércio. O site e suas dependências, usuários, tabelas, políticas e pagamentos não foram modificados. A conexão pública é a mesma utilizada pela web; não há segredos de serviço ou Stripe no cliente Android.

O login usa o mesmo serviço de autenticação e `has_access` é consultada no banco com a sessão do usuário. Livros e categorias continuam sujeitos às políticas atuais. As capas e os PDFs são privados e usam URLs assinadas. O leitor PDF, favoritos, marcações normalizadas e progresso usam as tabelas atuais. Ainda **não é um pacote pronto para a loja** e o projeto nativo não foi gerado.

Validação em 9/11/2026: build independente executado com sucesso, gerando `dist/client/index.html`, CSS, JavaScript e worker PDF.js. 29 testes móveis e 13 testes web selecionados passaram. O pacote estático foi servido em localhost:8082 sem servidor TanStack. No navegador móvel, uma sessão autorizada existente foi validada no Auth e em `has_access`, a biblioteca retornou 163 livros, um PDF privado real abriu, a navegação chegou à página 2 com texto selecionável e a saída retornou ao login, sem erros de execução. Escritas foram interceptadas durante esse teste para preservar dados existentes; persistência real de favoritos/marcações/progresso não foi comprovada. Nenhuma senha foi solicitada: o fluxo de e-mail/senha permanece pendente de teste pelo usuário. Não confundir teste de sessão com teste de senha ou de Android físico.

## Preparação local

Na pasta `mobile/android-app`:

1. `bun install`
2. `bun run test`
3. `bun run dev` para conferir o cliente em localhost:8081.
4. `bun run build` e confirmar `dist/client/index.html` e seus assets. Esse build independente foi comprovado neste ambiente. Não apontar Capacitor ao build SSR do site.
5. Somente após essa confirmação, `bun run android:add`, `bun run android:sync` e `bun run android:open`.

O `webDir` contém o SPA móvel confirmado. `dist/server` é um artefato auxiliar de prerenderização, não distribuído pelo Capacitor. `server.url` não foi configurado. O projeto Android e a compilação AAB precisam de Android Studio, SDK/JDK compatíveis e validação em aparelho; esses recursos não estão disponíveis neste ambiente. Nenhum APK/AAB foi gerado.

## Limites e segurança desta etapa

- Sessão nativa: `@aparajita/capacitor-secure-storage` 8.0.1 utiliza Android Keystore e AES/GCM, com adaptador assíncrono de Auth. Não guarda senha e não possui fallback em texto simples. No navegador, sessões ficam só em memória. Resta comprovar reinício, atualização de token, remoção ao sair e ausência em backups no Android real.
- Primeiro login e consulta de acesso exigem rede. Falhas não autorizam acesso. Os dados de biblioteca são recarregados no retorno ao primeiro plano e reconexão.
- Não há cadastro, preços, checkout, Stripe, administração ou links comerciais na árvore móvel.
- A chamada `has_access` verifica acesso no banco, mas não retorna o vencimento do titular familiar. A consulta completa de validade requer ligação autenticada ao servidor publicado.
- As funções TanStack web não são chamadas por URLs internas a partir do cliente Android. Uma interface de servidor para o cliente local, se necessária, deve ser autorizada especificamente; não desativar CSRF ou alterar webhooks.
- Arquivos cacheados na web não são transferidos para o aplicativo. Progresso tem fila por perfil no armazenamento protegido nativo, envio após revalidação e reconciliação por data com a web. Falhas mantêm a fila; favoritos e marcações exigem conexão. O PDF fica somente em memória e **leitura offline não está habilitada**: faltam validade de assinatura do titular confirmada e armazenamento criptografado de arquivos. O helper de validade nega vencimento desconhecido e limita a sete dias ou vencimento, o que vier primeiro. Deslocamento de áudio por caractere é local no esquema existente.
- O botão Voltar nativo fecha tela cheia, retorna do leitor à biblioteca e sai do aplicativo na biblioteca/login, sem retornar a telas comerciais. Comportamento lógico testado; bridge nativa ainda não validada em aparelho.
- Narração nativa, notificações Android e funcionamento com tela bloqueada não foram implementados por instalar Capacitor.

## Bloqueios para continuar

1. Validar e-mail/senha em aparelho, reinício da sessão e gravação real de favoritos/marcações/progresso com ações autorizadas. Sessão existente e leitura real já conferidas, sem modificar usuários/dados.
2. Autorizar, em escopo separado, caso necessário, a interface autenticada de acesso/validade entre o cliente local e o servidor publicado. A função web atual não é uma API externa estável.
3. Preparar SDK/JDK Android para gerar projeto/pacote, revisar regras de backup e testar plugins. Build estático passou; não declarar teste Android a partir de teste de navegador.
4. Habilitar offline somente após contrato completo de validade e identidade e armazenamento criptografado dos PDFs. Nenhuma alteração no servidor, políticas ou serviços compartilhados foi realizada.

## Arquivos desta etapa

Criados: `src/lib/secure-storage.ts`, `src/lib/sync.ts`, `src/lib/navigation.ts`, `src/components/PdfReader.tsx`, `src/routes/livro.$id.tsx`, `test/storage-sync.test.ts`.

Atualizados no pacote: `package.json`, `bun.lock`, `src/lib/cloud.ts`, `src/lib/access.ts`, rotas `index`, `__root`, `biblioteca`, `test/access.test.ts` e árvore de rotas gerada automaticamente. Documentação: este arquivo, `AGENTS.md`, `roadmap.md`. Nenhum arquivo funcional da versão web foi alterado.