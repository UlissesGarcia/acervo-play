# Acervo Play — preparação Android Reader

## O que foi preparado

`mobile/android-app` é um cliente TanStack Start separado, com Capacitor 8.6.0 e interface de login/biblioteca sem comércio. O site e suas dependências, usuários, tabelas, políticas e pagamentos não foram modificados. A conexão pública é a mesma utilizada pela web; não há segredos de serviço ou Stripe no cliente Android.

O login usa o mesmo serviço de autenticação e `has_access` é consultada no banco com a sessão do usuário. Livros e categorias continuam sujeitos às políticas atuais. As capas e os PDFs são privados e usam URLs assinadas. O leitor PDF, favoritos, marcações normalizadas e progresso usam as tabelas atuais. O projeto nativo foi gerado em `mobile/android-app/android`; ainda **não é um pacote compilado ou pronto para a loja**.

Validação em 9/11/2026: build independente executado com sucesso, gerando `dist/client/index.html`, CSS, JavaScript e worker PDF.js. 29 testes móveis e 13 testes web selecionados passaram. O pacote estático foi servido em localhost:8082 sem servidor TanStack. No navegador móvel, uma sessão autorizada existente foi validada no Auth e em `has_access`, a biblioteca retornou 163 livros, um PDF privado real abriu, a navegação chegou à página 2 com texto selecionável e a saída retornou ao login, sem erros de execução. Escritas foram interceptadas durante esse teste para preservar dados existentes; persistência real de favoritos/marcações/progresso não foi comprovada. Nenhuma senha foi solicitada: o fluxo de e-mail/senha permanece pendente de teste pelo usuário. Não confundir teste de sessão com teste de senha ou de Android físico.

## Preparação local

Na pasta `mobile/android-app`:

1. `bun install`
2. `bun run test`
3. `bun run dev` para conferir o cliente em localhost:8081.
4. `bun run build` e confirmar `dist/client/index.html` e seus assets. Esse build independente foi comprovado neste ambiente. Não apontar Capacitor ao build SSR do site.
5. O projeto já existe: executar `bun run android:sync` e `bun run test`, depois `bun run android:open`. Não repetir `android:add`. Os testes de empacotamento nativo exigem o build e a sincronização prévios em um checkout novo.

O `webDir` contém o SPA móvel confirmado. `dist/server` é um artefato auxiliar de prerenderização, não distribuído pelo Capacitor. `server.url` não foi configurado. A geração e sincronização nativas funcionaram sem SDK/JDK; compilação AAB exige as ferramentas abaixo, ausentes neste ambiente. Nenhum APK/AAB foi gerado.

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
3. Preparar SDK/JDK Android para compilar o projeto/pacote e testar plugins/backup em aparelho. Build estático e estrutura nativa passaram; não declarar compilação Android a partir de testes estáticos.
4. Habilitar offline somente após contrato completo de validade e identidade e armazenamento criptografado dos PDFs. Nenhuma alteração no servidor, políticas ou serviços compartilhados foi realizada.

## Arquivos desta etapa

Criados: `src/lib/secure-storage.ts`, `src/lib/sync.ts`, `src/lib/navigation.ts`, `src/components/PdfReader.tsx`, `src/routes/livro.$id.tsx`, `test/storage-sync.test.ts`.

Atualizados no pacote: `package.json`, `bun.lock`, `src/lib/cloud.ts`, `src/lib/access.ts`, rotas `index`, `__root`, `biblioteca`, `test/access.test.ts` e árvore de rotas gerada automaticamente. Documentação: este arquivo, `AGENTS.md`, `roadmap.md`. Nenhum arquivo funcional da versão web foi alterado.

## Projeto Android nativo — 9/11/2026

`cap add android` e `cap sync android` concluíram com Capacitor 8.6.0. Identificador/namespace: `com.ulissesgarcia.acervoplay`; nome de exibição: Acervo Play. MainActivity estende BridgeActivity, preservando os plugins existentes e o botão Voltar.

Criados pelo Capacitor: `android/settings.gradle`, `build.gradle`, `variables.gradle`, `gradle.properties`, `gradlew`, `gradlew.bat`, `gradle/wrapper/*`, `app/build.gradle`, `app/proguard-rules.pro`, `app/src/main/AndroidManifest.xml`, `app/src/main/java/com/ulissesgarcia/acervoplay/MainActivity.java`, recursos de strings/tema/layout/ícones/splash/FileProvider e testes Java de exemplo. `capacitor.settings.gradle` e `app/capacitor.build.gradle` registram os plugins de sessão protegida e App.

Sincronizados: `app/src/main/assets/public/` (27 arquivos iguais ao build, incluindo index.html e worker PDF.js), `capacitor.config.json`, `capacitor.plugins.json`, configuração Cordova auxiliar. Esses arquivos gerados são ignorados pelo Git e devem ser recriados com sync. Não há servidor remoto como substituto do app.

Ajustes de segurança: Manifest usa apenas INTERNET, HTTP sem criptografia bloqueado, FileProvider não exportado e atividade principal exportada somente para lançamento. Backup e transferência de dados privados foram excluídos com `allowBackup=false`, `res/xml/backup_rules.xml` e `res/xml/data_extraction_rules.xml`, incluindo SharedPreferences criptografadas e dados WebView; isso não apaga nem desativa a sessão no aparelho atual. `.gitignore` ampliado para arquivos de assinatura. Nenhum segredo de assinatura foi criado.

Validação: 35 testes passaram (29 anteriores + 6 de configuração nativa), todos os XMLs foram analisados e 27 arquivos web conferidos byte a byte após sync. Gradle Wrapper presente, versão 8.14.3; Android Gradle Plugin 8.13.0; Java source/target 21; minSdk 24, compileSdk/targetSdk 36. Não foi validado Manifest mesclado, AAPT, dependências Gradle ou comportamento em aparelho.

Ambiente: `java`, `javac`, `sdkmanager` e Gradle global ausentes; JAVA_HOME, ANDROID_HOME e ANDROID_SDK_ROOT não configurados. `./android/gradlew --version` falhou por falta de Java. Não se tentou representar build web/sync como compilação APK/AAB.

### Próximos passos para AAB (fora desta execução)

1. Instalar Android Studio compatível com AGP 8.13, JDK 21 e Android SDK Platform 36/Build Tools; configurar caminhos locais fora do repositório. Usar o Wrapper, sem precisar de Gradle global.
2. Em `mobile/android-app`: `bun install --frozen-lockfile`, `bun run build`, `bun run android:sync`, `bun run test`, `bun run android:open`.
3. No Android Studio, sincronizar Gradle e rodar em aparelho/emulador: login, sessão após reinício, saída, permissões, PDF, seleção, favorito, progresso e Voltar. Conferir Manifest mesclado e lint. Offline continua desabilitado.
4. Ícones e abertura da marca já aplicados (ver "Identidade visual nativa"); conferir no aparelho e no Android Studio antes da loja.
5. Usar **Build → Generate Signed App Bundle / APK → Android App Bundle**, criar/selecionar chave de upload fora do repositório e guardá-la com segurança. Não enviar chave ou senha pelo chat. Não há signingConfig com credenciais no projeto.
6. Gerar release assinado (destino usual `android/app/build/outputs/bundle/release/`), verificar versão/assinatura e enviar à faixa de testes da Play Console. A publicação e revisão da loja não foram executadas.
## Identidade visual nativa (9/11/2026)

- **Ícone adaptativo:** fundo terracota `#B55234` e a marca oficial (livro aberto com ondas, mesmo desenho de `src/components/Brand.tsx`) em creme como vetor (`res/drawable/ic_launcher_foreground.xml`), dentro da zona segura de 66dp; camada monocromática para ícones temáticos do Android 13+.
- **Ícones para Android 7 (API 24–25):** `mipmap-{mdpi…xxxhdpi}/ic_launcher.png` e `ic_launcher_round.png` (48–192 px).
- **Ícone da Google Play:** `app/src/main/ic_launcher-playstore.png` (512×512, não empacotado no app).
- **Abertura Android 12+:** fundo creme, marca terracota em vetor (`res/drawable/splash_icon.xml`) e imagem inferior "ACERVO PLAY / Leia. Ouça. Aprenda." (`drawable-*/splash_branding.png`, `values-v31/styles.xml`). O Android 12+ só permite ícone e essa imagem inferior.
- **Abertura Android 7–11:** `res/drawable/launch_splash.xml` centraliza marca, nome e slogan (`drawable-*/splash_content.png`) sobre creme, sem esticar.
- **Regerar imagens:** `python3 brand/generate_native_brand.py` (Playwright + fontes Playfair Display/Montserrat). Os vetores XML são editados à mão.
- Os padrões do Capacitor (robô, `splash.png`) foram removidos. O tema de abertura continua `AppTheme.NoActionBarLaunch`, trocado pelo Capacitor por `AppTheme.NoActionBar` ao iniciar; nenhuma função do app foi alterada.
- Verificado por testes e prévia renderizada; aparência real no lançador e na abertura ainda precisa de conferência em aparelho/emulador.

## AAB de produção pelo GitHub (16/11/2026)

Dois fluxos separados em `.github/workflows/`:

- `main.yml` — **APK de teste** (chave de depuração, a cada push na `main`). Não serve para a Google Play e não usa segredos.
- `android-release.yml` — **AAB de produção**, só quando acionado à mão (Actions → "Acervo Play - AAB de produção" → Run workflow) a partir da `main`, informando versão (ex.: `1.0.0`) e número da versão (inteiro, sempre maior que o último enviado à Play).

Proteções do fluxo de produção: permissão somente leitura no repositório, token do checkout descartado, ações fixadas por commit, dependências instaladas exatamente pelos `bun.lock`, testes do app antes de compilar, chave restaurada com permissão 600 em pasta temporária e apagada ao final (mesmo em falha), conferência de assinatura (recusa AAB sem assinatura ou com chave de depuração) e soma SHA-256 junto do AAB. O Gradle recusa `bundleRelease`/`assembleRelease` sem as quatro variáveis `ACERVO_UPLOAD_*` (Android Studio com "Generate Signed Bundle" continua funcionando).

### Configuração única (feita pelo dono do repositório)

1. Criar a chave de upload **no seu computador** (guarde o arquivo e as senhas fora do repositório, em local seguro com cópia de segurança):
   `keytool -genkeypair -v -keystore acervo-upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000`
2. Converter em texto: `base64 -w 0 acervo-upload.jks > acervo-upload.b64` (macOS: `base64 -i acervo-upload.jks -o acervo-upload.b64`).
3. No GitHub: Settings → Environments → New environment → `android-production`. Recomendado: em "Deployment protection rules", marcar "Required reviewers" (você) e limitar "Deployment branches" à `main`.
4. Nesse ambiente, adicionar os segredos: `ANDROID_UPLOAD_KEYSTORE_BASE64` (conteúdo do `.b64`), `ANDROID_UPLOAD_KEYSTORE_PASSWORD`, `ANDROID_UPLOAD_KEY_ALIAS` (`upload`), `ANDROID_UPLOAD_KEY_PASSWORD`. Apagar o `.b64` depois.
5. Na Play Console, usar a Assinatura de apps do Google Play; essa chave é a de upload. O resumo da execução mostra a impressão SHA-256 do certificado para conferir em Integridade do app.

O AAB fica disponível 30 dias como artefato da execução. O envio à Play Console continua manual.
