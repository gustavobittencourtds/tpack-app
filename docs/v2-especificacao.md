# TPACK v2: especificação da reescrita

Reescrita completa do sistema. Nomes, rotas, serviços, relações, tecnologias e telas são novos. Os dados do MongoDB não serão migrados.

## Base no artigo

O sistema vem do TCC "Um Sistema de Avaliação e Gestão das Competências Docentes com Base no Modelo TPACK" (IFRS Campus Porto Alegre). O propósito e os diferenciais do artigo não mudam. Em caso de conflito, o artigo e o comportamento estatístico do sistema aprovado têm prioridade sobre as melhorias desta especificação.

Diferenciais que a v2 precisa preservar (Quadro 1 do artigo):

- Escala Likert de 1 a 5 com intervalo de 0,1.
- Cálculos estatísticos automáticos e explicações sobre as métricas.
- Interpretação e sugestões com base nos resultados.
- Gerenciamento e histórico das rodadas de aplicação.

Trabalhos futuros previstos no artigo e como são tratados:

- Subgrupos de professores: entram na v2, com área e etapa.
- Inteligência artificial via MCP: fica para depois da v2, e os relatórios já são preparados para isso.

## Stack

| Área         | Escolha                                                      |
| ------------ | ------------------------------------------------------------ |
| Aplicação    | Next.js (App Router), em um único app, sem separar BFF e SPA |
| Linguagem    | TypeScript em modo estrito                                   |
| Banco        | Postgres no Neon                                             |
| ORM          | Prisma                                                       |
| Autenticação | Better Auth, com sessão em cookie `httpOnly`                 |
| Validação    | Zod                                                          |
| Interface    | Tailwind e shadcn/ui                                         |
| E-mail       | Gmail via SMTP, com fila no banco                            |
| Hospedagem   | Vercel                                                       |
| Testes       | Vitest e Playwright, rodando no GitHub Actions               |

## Funcionalidades

### Cadastro e acesso

- O cadastro é aberto, cria a escola e o gestor e fica pendente de aprovação manual.
- O gestor confirma o e-mail por um link que vale 24 horas. Sem isso, não entra, e a escola não pode ser aprovada. Quem não recebeu o link entra com o e-mail e a senha para receber outro. Redefinir a senha também confirma o e-mail.
- O link de confirmação abre uma tela com um botão, para programas que visitam os links dos e-mails não confirmarem por engano.
- O administrador da plataforma recebe um e-mail a cada solicitação confirmada e aprova ou recusa em uma tela restrita. O gestor é avisado do resultado.
- O administrador pode suspender uma escola aprovada e reativá-la depois. A suspensão bloqueia o gestor, os links do questionário e o envio de convites, sem apagar nada. O prazo das rodadas continua contando. A escola de um administrador não pode ser suspensa.
- Enquanto a escola estiver pendente, recusada ou suspensa, o gestor não acessa o sistema.
- O administrador também pode aplicar o questionário: cria a própria escola na tela de administração, já aprovada, e alterna entre as duas áreas pelo menu. Ele nunca vê os dados de outras escolas.
- Em "Minha conta", cada pessoa vê o e-mail e altera o nome, o nome da escola (gestores) e a senha.
- Uma escola pode ter até 10 pessoas na gestão, contando os convites pendentes, e todas têm o mesmo acesso. Em "Minha conta", qualquer uma delas convida por e-mail e remove outra. Ninguém remove a si, e por isso a escola nunca fica sem gestão.
- O convite para a gestão é um link que vale 7 dias e uma vez só. Reenviar ou cancelar invalida o anterior. Quem não tem conta cria uma ao aceitar, com o e-mail já confirmado. Quem já tem só confirma, sem mudar a senha. Cada e-mail fica em uma única escola, e só quem abre o link é informado de que já está em outra.
- Quem é removido perde o acesso na hora e continua com a conta, sem escola. Os professores, as rodadas e as respostas ficam na escola.
- O login usa e-mail e senha, com recuperação e alteração de senha. O avaliador do artigo apontou a falta da alteração.
- A sessão dura 7 dias e pode ser revogada no servidor.

### Professores

- O cadastro tem nome e e-mail obrigatórios, além de área do conhecimento e etapa de ensino opcionais. Área e etapa são listas fixas com a opção "Outra", para os filtros do relatório não dividirem o mesmo grupo por diferenças de digitação.
- O e-mail é único dentro de cada escola.
- A importação por CSV mostra uma prévia com linhas válidas, erros por linha e e-mails já existentes. Só grava depois da confirmação, e os duplicados são ignorados.
- Arquivar é o padrão: tira o professor das listas e preserva os resultados.
- A exclusão definitiva só vale para quem já foi arquivado. Ela remove os dados pessoais, incluindo área e etapa, e mantém as respostas anônimas nos agregados.

### Rodadas

- O ciclo é rascunho, aberta e encerrada. Selecionar professores e enviar continua sendo um fluxo único, como no sistema aprovado. A rodada só fica em rascunho se o gestor sair antes de enviar.
- O gestor define a data de encerramento. A rodada encerra sozinha nessa data e pode ser prorrogada.
- Convites e lembretes que ainda não saíram ficam parados quando a rodada encerra. Se ela for reaberta, o gestor pode continuar o envio, já com o prazo novo.
- Uma escola pode ter várias rodadas abertas ao mesmo tempo.
- Com a rodada aberta, o gestor pode adicionar professores e cancelar convites de quem ainda não respondeu. Respostas enviadas não são removidas.
- O convite usa um modelo fixo de e-mail, com uma mensagem opcional do gestor.
- O botão de lembrete envia e-mail só para os pendentes e mostra quando foi o último envio. O link continua o mesmo. Há intervalo mínimo de uma hora entre lembretes, e professores arquivados não os recebem.
- A rodada também pode enviar lembretes automáticos, um 3 dias antes do encerramento e outro na véspera, às 9h de Brasília. A opção vem marcada em rodadas novas e pode ser ligada ou desligada com a rodada aberta. Só recebe quem ainda não respondeu e foi convidado antes daquele dia. Um lembrete manual, ou a abertura da rodada, a partir da data marcada já conta como o lembrete daquela data.
- Os professores podem ser filtrados por nome, e-mail, área e etapa antes de selecionar. A seleção continua valendo para quem fica fora do filtro, e a tela mostra quantos são.
- "Repetir rodada" abre uma rodada nova com a mensagem, a opção de lembretes e os professores ainda ativos de outra já enviada. Título e prazo não são copiados, e nada é gravado até salvar ou enviar.
- O rascunho é salvo por um botão explícito, sem salvamento automático ao sair da tela.
- Para quem não concluiu, o reenvio gera um novo link, invalida o anterior e preserva o progresso.
- Para quem já respondeu, o reenvio pede confirmação e abre um novo preenchimento. Quando o novo for enviado, a resposta anterior sai das estatísticas e continua no histórico, marcada como substituída. Até lá, a anterior continua valendo.
- Cada convite mostra o status de envio e permite tentar de novo em caso de falha.
- Toda ação de envio tem retorno visual evidente de sucesso e de erro, como pedido na validação do artigo.

### Questionário do professor

- O professor acessa por um link único, sem login.
- A primeira tela explica a finalidade, informa que o gestor vê as respostas individuais, traz o contato da escola e pede um aceite, registrado com data e versão do texto.
- Há uma seção por tela, com barra de progresso e botões de voltar e avançar.
- A escala é um slider de 1,0 a 5,0 com passo de 0,1. Não tem valor até o primeiro toque. O valor fica em destaque, com botões − e + para ajuste fino. Os botões só funcionam depois da primeira resposta, para não induzir um valor a partir do meio da escala. Antes dela, a tela já avisa que dá para ajustar de 0,1 em 0,1.
- O slider trata os gestos por conta própria, porque no Safari do iPhone o controle nativo não responde ao toque na barra. No toque, só um toque completo ou um arraste na horizontal contam, para rolar a página não gravar respostas. Teclado e leitores de tela usam o controle nativo.
- As 31 questões de escala são obrigatórias, e o comentário final é opcional. O aviso de questões sem resposta fica no rodapé, para o conteúdo não mudar de lugar quando a pessoa responde.
- Cada resposta é salva na hora, e o mesmo link retoma de onde parou em qualquer aparelho.
- Uma tela de revisão aparece antes do envio final. Depois do envio, as respostas ficam travadas.
- Depois do envio, o servidor manda um e-mail de confirmação com a cópia das respostas, como sugerido na validação do artigo. O texto de aceite informa isso.
- A sinalização de conclusão do envio precisa funcionar no Safari, onde o artigo registrou instabilidade.
- Link inválido, substituído, rodada encerrada e resposta já enviada têm mensagens próprias.
- O conteúdo é fixo na v1: 28 questões do TPACK.xs, 3 sobre uso de TDIC e 1 comentário. O banco já guarda versões do instrumento.

### Relatórios

- Os resultados aparecem assim que houver respostas, marcados como parciais enquanto a rodada estiver aberta, junto com a taxa de resposta.
- Cada questão mostra média, desvio padrão, mediana, moda, amplitude e coeficiente de variação, agrupada pelas dimensões do TPACK.xs. Esta é a análise central do artigo.
- Cada questão abre um detalhamento com definição, interpretação e sugestão prática para as 6 métricas, conforme as regras abaixo.
- Como acréscimo, cada construto mostra um resumo. A nota de cada professor em um construto é a média das 4 questões dele, e as estatísticas são calculadas sobre essas notas.
- Os gráficos são de barras na escala de 1 a 5, com a média de cada questão por dimensão, além do resumo por construto. Só a forma de visualização muda em relação à pizza do sistema aprovado.
- Os títulos dos construtos trazem a sigla do guia. No TCK, os relatórios usam o nome do artigo, "Conhecimento tecnológico do conteúdo". O questionário mantém o título do sistema aprovado, "Conhecimento do conteúdo tecnológico".
- As questões de TDIC aparecem em uma seção própria, fora dos construtos TPACK, e os comentários são listados.
- A página da rodada tem três abas: Resumo, Questões e Professores. Antes da primeira resposta, abre em Professores. Os filtros acompanham a troca de aba.
- O resumo começa pelas questões que mais pedem atenção, até três, com o motivo. Entram as questões dos construtos com média abaixo de 3,5, da menor para a maior, e depois as que têm desvio padrão acima de 1. São os mesmos limites das interpretações, sem nota nova.
- O detalhamento mostra a distribuição das respostas, em colunas de meio ponto, com o número de professores escrito em cima. Quem está no limite entra na faixa de cima, então 3,5 nunca aparece em laranja. O gráfico não identifica ninguém. O mesmo gráfico resume as notas de cada construto.
- Com dois ou mais grupos informados, o resumo mostra a nota de cada área e de cada etapa lado a lado, por construto, com o número de respostas de cada grupo.
- Os filtros por área e etapa sempre mostram quantas respostas compõem o número.
- O gestor escolhe as rodadas a comparar e vê as notas por construto lado a lado, com a diferença.
- Quando os grupos mudam entre as rodadas, a tela avisa e permite contar só quem respondeu a todas. Professores excluídos ficam fora dessa conta. A evolução de cada professor aparece por construto, e também na página dele.
- A página de cada professor lista as rodadas dele, as notas por construto e as respostas.
- O resumo por construto aponta os mais altos, os mais baixos e onde o grupo diverge, sem classificar construtos em baixo, médio e alto. Construtos empatados no valor exibido são todos citados; se o empate for entre todos, uma frase única diz isso. Sem desvio entre as respostas, como em uma rodada com uma só, a divergência não aparece.
- No PDF, emojis aparecem como `[emoji]` e setas como `->`, porque a fonte padrão não tem esses caracteres. Na tela e no CSV, o texto fica completo.
- A rodada completa é exportada em PDF e CSV. O PDF traz data, número de professores e as tabelas por dimensão, com as 6 métricas de cada questão, como no sistema aprovado. Também traz as prioridades, o gráfico dos construtos, os grupos lado a lado e o detalhamento de cada questão, com distribuição, interpretação e sugestão, além da sugestão de cada construto com nota abaixo de 3,5.
- O CSV para pesquisa usa códigos curtos (`PK1` a `TDIC3` e as notas `PK_nota` a `TPACK_nota`), vírgula, ponto decimal e nenhum acento, o formato que JASP, SPSS e R leem sem ajuste. Não tem nome, e-mail, data nem comentários. O código do participante muda de uma rodada para outra e a ordem das linhas não segue a alfabética. Em grupos pequenos, área e etapa ainda podem indicar quem respondeu, e a tela avisa. Um dicionário explica cada coluna.
- As respostas individuais de cada professor são exportadas em PDF e CSV.
- Os CSV exportados neutralizam células iniciadas por `=`, `+`, `-` ou `@`, porque nomes vindos de importação podem virar fórmulas ao abrir a planilha.
- Os CSV usam ponto e vírgula, vírgula decimal e BOM, o formato que o Excel em português abre direto.
- No relatório da rodada, os comentários aparecem sem o nome do professor. O nome fica na página dele.
- As barras usam verde `#14632F` e laranja `#C96F1A`, par validado para os três tipos de daltonismo. A cor nunca aparece sozinha: o valor fica escrito e as médias abaixo de 3,5 ganham o rótulo "Abaixo de 3,5". As barras não têm linha de referência.

### Guia e telas gerais

- A apresentação explica o TPACK, o TPACK.xs e as funcionalidades em uma página pública, e cada construto tem uma explicação curta no relatório. Os avaliadores do artigo pediram mais explicação desses conceitos.
- Ao entrar, o gestor vê um painel com rodadas abertas, taxa de resposta, prazos próximos, falhas de envio e atalho para nova rodada.
- O visual segue a [proposta aprovada](https://claude.ai/artifact/EKM2FvY6kgav6V634z4vgY): moderno, só com tema claro, acessível e adaptado a celular e computador.
- As cores derivam da marca dos Institutos Federais. O verde institucional `#2F9E41` não tem contraste para texto branco, então fundos e botões usam `#0E3B22` e `#14632F`. O vermelho `#CD191E` fica na marca e em alertas, nunca em resultados. Os tons oficiais ainda precisam ser confirmados com o IFRS.
- O logo do IFRS não é usado, para não sugerir um produto oficial da instituição.
- Nos relatórios, a nota fica sempre à direita da questão ou dimensão. A lista de professores não usa tabela: em telas estreitas, cada professor vira um bloco com ações de pelo menos 44 px.

## Regras de cálculo

As fórmulas e os limites abaixo vêm do sistema aprovado (`report.ts` e `round.tsx`) e não mudam. Ficam isolados em funções puras, cobertas por testes. Os exemplos do PDF da Figura A.13 do artigo entram nos testes como referência.

- A média, a mediana e a amplitude seguem as definições usuais.
- O desvio padrão é populacional (divisão por `n`), como no sistema aprovado. Exemplo da Figura A.13: as respostas 3,0 e 3,2 dão média 3,10, desvio 0,10 e CV 3,23%.
- O coeficiente de variação é o desvio padrão dividido pela média, em porcentagem.
- A moda retorna todos os valores empatados, como na Figura A.13. Com três ou mais respostas, todas diferentes, a tela e as exportações mostram "Sem moda" no lugar da lista, que seria a de todas as respostas.
- A nota do construto entra nas estatísticas sem arredondamento. Uma nota de 3,475 fica abaixo do limite de 3,5. Só a exibição arredonda, com a metade para cima: 4,675 aparece como 4,68.
- A taxa de resposta, acrescentada na v2, é o total de envios finais dividido pelos convites não cancelados.
- Só o último preenchimento enviado de cada convite entra nas estatísticas. Rascunhos e respostas substituídas ficam de fora.

### Interpretações e sugestões

| Métrica                 | Definição                                   | Condição                    | Interpretação                                                                                 | Sugestão                                                                                      |
| ----------------------- | ------------------------------------------- | --------------------------- | --------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Média                   | Este é o valor médio das respostas.         | `< 3,5`                     | Uma média baixa indica que o grupo não se sente confiante.                                    | Considere oferecer treinamentos ou suporte para fortalecer essa prática entre os professores. |
|                         |                                             | `>= 3,5`                    | Uma média alta mostra segurança na prática.                                                   | Continue incentivando e aprimorando essa prática, pois está bem consolidada.                  |
| Desvio padrão           | Mostra o quanto as respostas variaram.      | `> 1`                       | Se for alto, significa que há muitas opiniões diferentes.                                     | Promova discussões para alinhar as percepções.                                                |
|                         |                                             | `<= 1`                      | Se for baixo, todos responderam de forma parecida.                                            | O grupo está alinhado; aproveite para consolidar essa prática.                                |
| Mediana                 | Representa a resposta do "meio".            | distância da média `> 0,5`  | Se for muito diferente da média, pode haver algumas respostas muito altas ou muito baixas.    | Analise os extremos (respostas muito altas ou muito baixas) para entender as divergências.    |
|                         |                                             | distância da média `<= 0,5` | A maioria das respostas está próxima da média, indicando consistência.                        | A consistência das respostas sugere que o grupo está alinhado.                                |
| Moda                    | É a resposta mais comum.                    | distância da média `> 0,5`  | Quando está longe da média, indica que a resposta mais escolhida não representa o grupo todo. | Identifique os motivos pelos quais a resposta mais comum não reflete o grupo.                 |
|                         |                                             | distância da média `<= 0,5` | A resposta mais comum reflete bem a opinião do grupo.                                         | A resposta mais comum é representativa; use-a como base para decisões.                        |
| Amplitude               | Diferença entre a menor e a maior resposta. | `> 2`                       | Uma amplitude grande mostra que as percepções são muito variadas.                             | Promova discussões para entender as diferentes percepções e buscar consenso.                  |
|                         |                                             | `<= 2`                      | As respostas estão próximas, mostrando que o grupo pensa de forma semelhante.                 | O grupo está alinhado; aproveite para fortalecer essa prática.                                |
| Coeficiente de variação | Indica a variação proporcional.             | `> 20%`                     | Quanto maior o CV, mais diferentes são as respostas.                                          | Identifique as causas da divergência e promova ações para alinhar as percepções.              |
|                         |                                             | `<= 20%`                    | Um valor baixo mostra que o grupo pensa parecido.                                             | O grupo está alinhado; consolide essa prática.                                                |

Correção necessária: com mais de uma moda, o sistema atual calcula `NaN` e sempre cai em "reflete bem". Na v2, a regra usa a moda mais distante da média, porque um empate longe da média também indica que o valor mais comum não representa o grupo.

Os textos da tabela não mudam, mas três situações usam textos próprios, porque os aprovados se contradiriam ou afirmariam algo que as respostas não mostram. Os limites e as fórmulas continuam os mesmos:

- **Métricas em desacordo:** quando desvio padrão, mediana, amplitude ou coeficiente de variação passa do limite, as demais deixam de dizer que o grupo está alinhado. Elas citam quais métricas apontam diferenças.
- **Uma só resposta:** todas as métricas, menos a média, informam que ainda não dá para comparar os professores.
- **Nenhuma resposta repetida:** a moda informa que não há uma resposta mais comum.

### Sugestões por construto

Quando a nota de um construto fica abaixo de 3,5, o detalhamento mostra uma sugestão para ele, uma vez só, com o começo "Para este construto:". Ela complementa as sugestões por métrica, que não mudam. O limite é o mesmo da média.

Os textos ficam em `construct-suggestions.ts` e não vêm do artigo nem do TPACK.xs. Foram escritos a partir dos quatro itens de cada construto e de estudos sobre formação de professores, citados no guia. A tela, o PDF e o guia dizem isso. Regras para mudar um texto:

- Acompanhar os itens do construto no questionário.
- Falar em apoio, porque as respostas são uma autoavaliação.
- No TK, ligar a prática com tecnologia a uma aula. Harris, Mishra e Koehler (2009) argumentam que ensinar só a ferramenta pouco ajuda a ensinar com ela.
- No CK, levar o estudo para o planejamento. Em matemática e ciências, formações voltadas ao PCK tiveram efeito maior que as só de conteúdo (Fukaya et al., 2024).

CK e TCK têm a base mais fraca: os estudos lidos sustentam a definição do construto, e não o resultado de uma formação específica.

## Modelo de dados

- **Acesso:** `School`, `User`, `SchoolMember`, `ManagerInvite` (convites para a gestão, únicos por escola e e-mail) e as tabelas do Better Auth (sessões e contas). `School.status` é `PENDING`, `APPROVED`, `REJECTED` ou `SUSPENDED`. `User.isPlatformAdmin` identifica o administrador.
- **Professores:** `Teacher` com `schoolId`, `name`, `email`, `area`, `stage` e `archivedAt`. Único por `(schoolId, email)`, com e-mail normalizado.
- **Instrumento:** `Instrument` (versão), `InstrumentSection` (construto ou seção) e `Question` (tipo, texto e ordem). São dados globais, criados por seed.
- **Rodada:** `Round` com `schoolId`, `instrumentId`, número único por escola, título, status, `closesAt`, `inviteMessage` e `autoReminders`.
- **Convite:** `Invitation` com `roundId`, `schoolId`, `teacherId`, `tokenVersion`, `status`, `lastReminderAt`, além de cópias de área e etapa no momento do envio. Único por `(roundId, teacherId)`.
- **Preenchimento:** `Submission` com `invitationId`, `status` (`DRAFT`, `SUBMITTED` ou `SUPERSEDED`), `consentAt`, `consentVersion`, `startedAt` e `submittedAt`. Cada novo envio final substitui o anterior na mesma transação.
- **Resposta:** `Answer` com `submissionId`, `questionId`, `scaleValue Decimal(2,1)` e `textValue`. Único por `(submissionId, questionId)`.
- **Operação:** `EmailOutbox` (tipo, destinatário, status, tentativas e erro) e `AuditLog`.

Garantias no banco:

- Chaves estrangeiras compostas com `schoolId` em `Invitation` impedem ligar a rodada de uma escola ao professor de outra.
- Uma constraint `CHECK`, aplicada por SQL na migration, limita `scaleValue` a valores de 1,0 a 5,0.
- Um índice único garante um único número de rodada por escola.
- Índices únicos parciais, aplicados por SQL na migration, garantem no máximo um rascunho e um preenchimento `SUBMITTED` por convite.
- O envio final é uma transação que valida as obrigatórias, substitui o preenchimento anterior e muda o status uma única vez.

## Segurança

- O link do professor tem o formato `/q/<invitationId>.<assinatura>`. A assinatura é um HMAC-SHA256 de `invitationId` e `tokenVersion`, com segredo exclusivo, e a comparação é feita em tempo constante.
- O lembrete reaproveita o link porque a versão não muda. O reenvio incrementa `tokenVersion`, e o link anterior deixa de valer.
- Esse link só dá acesso ao próprio convite. Não é sessão e nunca alcança rotas do gestor.
- Toda operação do gestor passa por um `requireManager()` central, que devolve o `schoolId` da sessão. Os services exigem `schoolId` em todas as consultas.
- A tela do administrador passa por um `requirePlatformAdmin()` central.
- O convite para a gestão usa um link assinado do mesmo jeito, com o id e a validade do convite. O link nunca é gravado: ele é gerado de novo a cada envio.
- Nenhuma rota aceita destinatário de e-mail vindo do cliente, menos o convite para a gestão, limitado a 20 por hora em cada escola e a 3 por hora para o mesmo destinatário.
- A tarefa diária dos lembretes só roda com o segredo `CRON_SECRET`, que a Vercel manda no cabeçalho.
- Toda entrada é validada com Zod.
- Mensagens de login e de recuperação de senha não revelam se o e-mail existe.
- Login, recuperação de senha e questionário têm limite de tentativas. O login tem dois: por endereço IP e por conta. O da conta vale também para e-mails sem cadastro, e redefinir a senha o libera.
- Logs nunca incluem tokens, senhas ou respostas. De um erro inesperado, registram só o tipo, o código e o lugar, porque a mensagem pode trazer dados pessoais.
- Cada exportação fica registrada em `AuditLog`, com quem baixou, o arquivo e a rodada ou o professor.
- As páginas com link de professor, de convite para a gestão, de confirmação de e-mail e de redefinição de senha usam `Referrer-Policy: no-referrer`.
- Testes automáticos verificam o isolamento entre escolas em cada operação.

## E-mail

- Limite: o Gmail tem cota diária (cerca de 500 envios em contas comuns; confirmar para a conta usada). A tela de envio avisa quando o lote se aproxima desse limite.
- Fila: os e-mails entram primeiro em `EmailOutbox`, menos os de confirmação e de redefinição de senha, que saem direto porque o link é uma credencial. A tela de envio processa em lotes curtos, para respeitar o tempo máximo das funções da Vercel, e mostra o progresso. Falhas ficam visíveis e podem ser reenviadas.
- Tarefa diária: uma só, para os lembretes automáticos. Ela respeita a cota do dia e o tempo máximo da função, e o que não couber sai na execução seguinte ou pelo botão "Continuar envio". A Vercel pode pular ou repetir uma execução: a próxima recupera a que faltou, e a repetida não envia de novo.
- O encerramento por data não depende da tarefa: é verificado nas leituras e gravações, comparando `closesAt` com o horário atual.
- Remetente: o nome da escola aparece no nome do remetente, e o e-mail de quem enviou entra como `Reply-To`. Se essa pessoa saiu da gestão, entra o de quem está nela há mais tempo.
- Provedor: o envio fica atrás de uma interface, para permitir a troca por um serviço transacional sem mudar o resto.

## Preparação para o agente futuro

Um agente vai interpretar resultados, responder dúvidas e dar sugestões, como o artigo prevê com o protocolo MCP. Ele não entra na v1 e não substitui as interpretações e sugestões das regras acima. Os relatórios ficam em services com dados estruturados, reutilizáveis por ele. Antes de construí-lo, será preciso decidir o tratamento das respostas identificadas enviadas ao modelo e atualizar o texto de aceite.

## Padrões de código

- **Estrutura:** monolito modular, com `src/app` só para rotas e telas, `src/modules` para regras por funcionalidade e `src/lib` para infraestrutura.
- **Módulos:** seguem o formato `service.ts`, `schemas.ts`, `actions.ts` e testes ao lado do código.
- **Dependências:** tela, action, service e banco, nessa direção, com regra de lint.
- **Estatística:** `statistics.ts` e `interpretation.ts` são funções puras, usadas pela tela, pelo PDF, pelo CSV e pelo agente futuro.
- **Abstrações:** sem repositórios genéricos ou injeção de dependência. A exceção é o provedor de e-mail.
- **Idioma:** código em inglês, interface e URLs em português.
- **Testes:** unitários (Vitest), integração em Postgres real (Vitest) e navegador (Playwright em Chrome, WebKit e celular, com axe). A exigência máxima fica em estatísticas, isolamento entre escolas e envio de respostas.
- **Automação:** ESLint e Prettier no commit. Lint, tipos, testes, auditoria e testes de navegador no GitHub Actions.

## Fases

Cada fase termina com testes passando e commit na branch `v2`.

1. **Base:** remover o código antigo, criar o projeto Next.js, Prisma, Neon, autenticação, CI e o layout com o sistema visual.
2. **Acesso:** cadastro, aprovação manual, login, recuperação de senha e isolamento por escola.
3. **Professores:** cadastro, CSV com prévia, arquivamento e exclusão definitiva.
4. **Instrumento e rodadas:** seed das questões, ciclo da rodada, fila de e-mails, convites, lembretes e reenvio.
5. **Questionário:** aceite, slider, salvamento automático, revisão, envio e confirmação. Ao terminar, o usuário cria o banco no Neon e a senha de app do Gmail para o primeiro teste real do fluxo.
6. **Relatórios:** cálculos, gráficos, filtros, comparação, página do professor e exportações.
7. **Acabamento:** painel, página pública, acessibilidade, teste completo do fluxo, inclusive no Safari (WebKit), e publicação na Vercel.
8. **Validação:** repetir o checklist do Apêndice B e o questionário SUS do Apêndice C com professores, para comparar com os 86,7 pontos do artigo. Essa nota se refere à interface antiga e não pode ser atribuída à v2 sem nova aplicação.

## Funcionalidades atuais e onde ficam

| Hoje                                   | Na v2                                                |
| -------------------------------------- | ---------------------------------------------------- |
| `index.tsx`, página inicial            | Página pública, junto ao guia                        |
| `register.tsx` e `login.tsx`           | Cadastro com aprovação, login e recuperação de senha |
| `professors.tsx`                       | Professores, CSV e criação de rodada                 |
| `admin.tsx`                            | Painel e lista de rodadas                            |
| `round.tsx`                            | Relatório da rodada e gestão de convites             |
| `questionnaires.tsx` e `respostas.tsx` | Página do professor, com histórico e respostas       |
| `survey.tsx`                           | Questionário por link único                          |
| `tpack.tsx`                            | Guia público e ajuda nos relatórios                  |

## Pendências do usuário

- Tornar o repositório privado no GitHub.
- Criar o projeto no Neon e fornecer as URLs de conexão no `.env`.
- Promover a própria conta a administrador com `npm run admin:promote`, no banco de produção.
- Criar uma senha de app do Gmail para a v2, sem commitá-la.
- Revisar o texto de aceite antes de publicar, de preferência com um especialista em LGPD.
- Conseguir professores para a validação da fase 8.
