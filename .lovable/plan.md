# Acervo Play: preparação para áudio móvel em segundo plano

## Limite desta entrega
O Lovable mantém o aplicativo web. Uma versão móvel com áudio que continua ao bloquear a tela exige uma implementação nativa separada; não pode ser entregue apenas alterando o site ou instalando-o pela tela inicial.

Este plano prepara o leitor para essa integração. **Não entrega um aplicativo Android/iOS instalável nem habilita áudio em segundo plano na prévia.**

## O que preparar aqui
- Separar os comandos de narração do leitor, mantendo as vozes atuais do aparelho no navegador.
- Definir a integração que a versão móvel deverá implementar para receber o texto autorizado do livro, narrar sem depender da tela aberta e devolver a posição de leitura.
- Preservar pausa, retomada, velocidade, toque em palavras, marcações e dados pessoais por perfil.
- Manter somente vozes do aparelho, sem IA ou consumo de créditos.
- Documentar os requisitos Android/iOS e incluir testes do comportamento web e do contrato de integração, sem apresentar simulações como prova de funcionamento com tela bloqueada.

## Trabalho necessário fora do Lovable
- Implementar o motor móvel com vozes do sistema e reprodução em segundo plano.
- Compilar e assinar as versões Android/iOS com as ferramentas de cada plataforma.
- Testar em aparelhos reais: tela bloqueada, passagem entre páginas, pausas, chamadas, retomada, troca de perfil e expiração do acesso.
- A distribuição nas lojas exige as contas de desenvolvedor correspondentes; essa publicação não faz parte desta entrega.

## Detalhes técnicos
- Manter TanStack Start e a aplicação web existente; não substituir o projeto por um framework móvel.
- A reprodução móvel deverá manter sua própria fila e posição: um comando por trecho enviado pelo JavaScript não garante continuidade quando o sistema suspende a tela web.
- Android: serviço de reprodução em primeiro plano, sessão de mídia e gerenciamento de foco de áudio.
- iOS: vozes locais do sistema, sessão de áudio apropriada e modo de áudio em segundo plano.
- Encaminhar apenas texto do PDF já autorizado; nunca enviar credenciais ou tornar arquivos públicos. Aplicar também no motor móvel a validade de acesso e o isolamento por perfil.
- Não usar áudio silencioso, manter a tela acesa ou controles de mídia como falsa solução para áudio com tela bloqueada.

## Critério de conclusão
A preparação estará concluída quando os testes web e de integração passarem. O áudio com tela bloqueada continuará pendente até existir uma versão nativa compilada e validada em Android/iOS reais.