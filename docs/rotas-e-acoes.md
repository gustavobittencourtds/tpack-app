# Rotas e ações do servidor

A v2 não tem uma API REST como a v1. As telas chamam o servidor por **server actions** (funções em `src/modules/*/actions.ts`), e só quatro **rotas** respondem a requisições diretas. Este documento lista todas, com quem pode chamar cada uma e o que ela faz.

## Regras que valem para todas

- **Acesso primeiro:** a primeira linha de cada action ou rota confere quem chamou. Gestor usa `requireManager()`, administrador usa `requirePlatformAdmin()`, o questionário e o convite para a gestão conferem o link assinado, e a tarefa agendada confere o `CRON_SECRET`.
- **Escola vem da sessão:** o `schoolId` vem sempre de `requireManager()`. Nenhuma action aceita um id de escola vindo do navegador.
- **Validação:** toda entrada passa pelo Zod antes do service. Ids aceitam até 64 caracteres.
- **Erros:** um `AppError` vira a mensagem dele na tela. Qualquer outro erro vira "Não foi possível concluir agora. Tente novamente.", e o log registra só o tipo, o código e o lugar do erro (`errorSummary`), sem a mensagem, que pode trazer dados pessoais.
- **Formato:** as actions de formulário recebem `(estadoAnterior, formData)` e devolvem um `ActionState` (`idle`, `success` ou `error` com `fieldErrors`), definido em `src/lib/action-state.ts`. Algumas terminam com `redirect()`.
- **Origem:** o Next.js só aceita server actions chamadas pelo próprio site. As rotas de exportação são `GET` e só gravam o registro de quem baixou.

## Rotas

| Método        | Caminho                                    | Quem pode                     | O que faz                                                                |
| ------------- | ------------------------------------------ | ----------------------------- | ------------------------------------------------------------------------ |
| `GET`, `POST` | `/api/auth/*`                              | Depende do endpoint           | Autenticação do Better Auth. Só os endpoints da tabela abaixo respondem. |
| `GET`         | `/rodadas/[id]/exportar/estatisticas.csv`  | Gestor da escola da rodada    | Estatísticas por questão. Respeita os filtros da tela (`area`, `etapa`). |
| `GET`         | `/rodadas/[id]/exportar/respostas.csv`     | Gestor da escola da rodada    | Uma linha por professor, com todas as respostas.                         |
| `GET`         | `/rodadas/[id]/exportar/pesquisa.csv`      | Gestor da escola da rodada    | Respostas sem identificação direta, para JASP, SPSS ou R.                |
| `GET`         | `/rodadas/[id]/exportar/dicionario.csv`    | Gestor da escola da rodada    | O significado de cada coluna do arquivo para pesquisa.                   |
| `GET`         | `/rodadas/[id]/exportar/relatorio.pdf`     | Gestor da escola da rodada    | Relatório completo da rodada. Respeita os filtros.                       |
| `GET`         | `/professores/[id]/exportar/respostas.csv` | Gestor da escola do professor | Histórico do professor em todas as rodadas.                              |
| `GET`         | `/professores/[id]/exportar/respostas.pdf` | Gestor da escola do professor | O mesmo histórico, em PDF.                                               |
| `GET`         | `/api/cron/lembretes`                      | Vercel, com o `CRON_SECRET`   | Envia os lembretes automáticos do dia.                                   |

A rota dos lembretes roda uma vez por dia, às 12h UTC (9h em Brasília), no horário definido em `vercel.json`. Sem o segredo, devolve `401`. A resposta traz só quantidades: `queued`, `processed` e `waiting`.

As rotas de exportação devolvem `404` para id inválido, arquivo desconhecido ou rodada e professor de outra escola, e mandam para `/entrar` quem não entrou. Os arquivos saem com `Cache-Control: private, no-store`, porque têm dados pessoais. Cada arquivo entregue grava `DATA_EXPORTED` em `AuditLog`, menos o dicionário, que não tem dados de ninguém.

### Endpoints do Better Auth

A rota `/api/auth/*` só repassa os endpoints da lista em `src/lib/auth/allowed-paths.ts`. Os demais, como confirmação e troca de e-mail, edição do usuário, exclusão de conta, login social e gestão de sessões, devolvem `404`, porque pulariam as regras do sistema.

| Endpoint                       | Usado em                                    | Limite               |
| ------------------------------ | ------------------------------------------- | -------------------- |
| `POST /sign-in/email`          | Tela de login                               | 5 por minuto         |
| `POST /sign-out`               | Botão "Sair"                                | 100 por minuto       |
| `GET /get-session`             | Sessão atual                                | 100 por minuto       |
| `POST /change-password`        | Minha conta                                 | 5 por minuto         |
| `POST /request-password-reset` | Esqueci a senha                             | 3 a cada 15 minutos  |
| `POST /reset-password`         | Redefinir senha                             | 10 a cada 15 minutos |
| `GET /reset-password/[token]`  | Link do e-mail de redefinição               | 100 por minuto       |
| `GET /ok`, `GET /error`        | Verificação e erros internos do Better Auth | 100 por minuto       |

Os limites da tabela valem por endereço IP e ficam no banco, na tabela `RateLimit`. O login tem mais um, por conta: 10 tentativas a cada 15 minutos para o mesmo e-mail, com ou sem cadastro. Entrar ou redefinir a senha zera a contagem. O cadastro pelo Better Auth fica fechado: escola e gestor são criados juntos por `registerSchoolAction`.

## Server actions

### Escolas e administração (`src/modules/schools/actions.ts`)

| Action                    | Quem pode                | Recebe                                            | O que faz                                                                                                                                                  |
| ------------------------- | ------------------------ | ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `registerSchoolAction`    | Qualquer pessoa          | Nome da escola, nome, e-mail, senha e confirmação | Cria a escola pendente e o gestor, e envia o link de confirmação do e-mail. Responde igual para e-mail novo ou já cadastrado. Limite de 5 por hora por IP. |
| `approveSchoolAction`     | Administrador            | `schoolId`                                        | Aprova uma escola pendente ou recusada e avisa o gestor. Exige o e-mail do gestor confirmado.                                                              |
| `rejectSchoolAction`      | Administrador            | `schoolId`                                        | Recusa uma escola pendente e avisa o gestor.                                                                                                               |
| `suspendSchoolAction`     | Administrador            | `schoolId`                                        | Suspende uma escola aprovada, menos a de um administrador, e avisa o gestor.                                                                               |
| `reactivateSchoolAction`  | Administrador            | `schoolId`                                        | Reativa uma escola suspensa e avisa o gestor.                                                                                                              |
| `createAdminSchoolAction` | Administrador sem escola | Nome da escola                                    | Cria a escola do administrador, já aprovada, e leva ao painel.                                                                                             |
| `retryEmailsAction`       | Administrador            | Nada                                              | Tenta enviar de novo os e-mails da plataforma que falharam.                                                                                                |

### Confirmação de e-mail (`src/modules/auth/actions.ts`)

| Action               | Quem pode                 | Recebe         | O que faz                                                                                                                                                 |
| -------------------- | ------------------------- | -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `confirmEmailAction` | Quem tem o link do e-mail | Token assinado | Confirma o e-mail. Na primeira vez, avisa os administradores se a escola estiver pendente. O link vale por 24 horas, e cada e-mail recebe até 3 por hora. |

### Conta (`src/modules/account/actions.ts`)

| Action                | Quem pode   | Recebe                                          | O que faz                                                                                                                                        |
| --------------------- | ----------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `updateProfileAction` | Quem entrou | Nome e, para gestores aprovados, nome da escola | Salva o nome da pessoa e o da escola dela. O e-mail não muda. Quem não é gestor aprovado e envia nome de escola é redirecionado sem salvar nada. |

### Gestão da escola (`src/modules/managers/actions.ts`)

| Action                      | Quem pode                 | Recebe                                                               | O que faz                                                                                                                                             |
| --------------------------- | ------------------------- | -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `inviteManagerAction`       | Gestor                    | E-mail (`inviteEmail`)                                               | Convida uma pessoa para a gestão. A resposta não diz se o e-mail já tem conta ou outra escola. Limite de 20 por hora por escola e 3 por destinatário. |
| `resendManagerInviteAction` | Gestor                    | `inviteId`                                                           | Envia um link novo, com mais 7 dias, e invalida o anterior. Conta nos mesmos limites.                                                                 |
| `cancelManagerInviteAction` | Gestor                    | `inviteId`                                                           | Cancela o convite. O link deixa de valer.                                                                                                             |
| `removeManagerAction`       | Gestor                    | `userId`                                                             | Tira o acesso de outra pessoa da gestão, na hora. Ninguém remove a si.                                                                                |
| `acceptManagerInviteAction` | Quem tem o link do e-mail | Token assinado e, para quem não tem conta, nome, senha e confirmação | Liga a pessoa à escola e, se for o caso, cria a conta. O e-mail vem do convite, nunca do formulário. Limite de 20 a cada 15 minutos por IP.           |

### Professores (`src/modules/teachers/actions.ts`)

| Action                 | Quem pode | Recebe                         | O que faz                                                                                                |
| ---------------------- | --------- | ------------------------------ | -------------------------------------------------------------------------------------------------------- |
| `createTeacherAction`  | Gestor    | Nome, e-mail, área e etapa     | Cadastra o professor e volta à lista. E-mail repetido na escola dá erro no campo.                        |
| `updateTeacherAction`  | Gestor    | `teacherId` e os mesmos campos | Altera o professor e volta à lista.                                                                      |
| `archiveTeacherAction` | Gestor    | `teacherId`                    | Arquiva o professor. Ele sai das listas de envio, mas o histórico continua.                              |
| `restoreTeacherAction` | Gestor    | `teacherId`                    | Restaura um professor arquivado.                                                                         |
| `deleteTeacherAction`  | Gestor    | `teacherId`                    | Exclui o professor. Convites já respondidos ficam anônimos nos relatórios.                               |
| `previewImportAction`  | Gestor    | Arquivo CSV, até 512 KB        | Mostra o que será importado, sem gravar nada.                                                            |
| `confirmImportAction`  | Gestor    | O mesmo arquivo                | Lê o arquivo de novo e importa, ignorando os e-mails repetidos. A prévia vinda do navegador não é usada. |

### Rodadas (`src/modules/rounds/actions.ts`)

| Action                   | Quem pode | Recebe                                                                 | O que faz                                                                                                                                             |
| ------------------------ | --------- | ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `saveRoundAction`        | Gestor    | Título, prazo, mensagem, lembretes automáticos, professores e `intent` | Salva o rascunho. Com `intent=send`, abre a rodada e leva à tela de envio.                                                                            |
| `deleteDraftAction`      | Gestor    | `roundId`                                                              | Exclui um rascunho.                                                                                                                                   |
| `processEmailsAction`    | Gestor    | `roundId`                                                              | Envia um lote de 5 e-mails e devolve o progresso. A tela chama de novo até acabar. Em caso de falha, devolve `null`, e a tela mostra o erro genérico. |
| `closeRoundAction`       | Gestor    | `roundId`                                                              | Encerra a rodada antes do prazo.                                                                                                                      |
| `extendRoundAction`      | Gestor    | `roundId` e novo prazo                                                 | Muda o prazo e reabre a rodada, se estava encerrada.                                                                                                  |
| `remindPendingAction`    | Gestor    | `roundId`                                                              | Envia lembrete a quem não respondeu. Um lembrete por hora, no máximo.                                                                                 |
| `setAutoRemindersAction` | Gestor    | `roundId` e `enabled` (`1` ou `0`)                                     | Liga ou desliga os lembretes automáticos de uma rodada aberta.                                                                                        |
| `addTeachersAction`      | Gestor    | `roundId` e professores                                                | Convida mais professores para uma rodada aberta.                                                                                                      |
| `cancelInvitationAction` | Gestor    | `invitationId`                                                         | Cancela um convite ainda não respondido. O link deixa de valer.                                                                                       |
| `resendInvitationAction` | Gestor    | `invitationId`                                                         | Envia um link novo e invalida o anterior. Para quem já respondeu, permite responder de novo, mantendo a resposta antiga até o novo envio.             |

Todos os envios respeitam a cota diária de 450 e-mails, somando todas as escolas.

### Questionário (`src/modules/survey/actions.ts`)

Estas actions são públicas. O acesso vem só do link assinado, `/q/<convite>.<assinatura>`, e nenhuma aceita um id de convite vindo do navegador. Elas devolvem `{ ok: true }` ou `{ ok: false, reason }` em vez de `ActionState`, porque não vêm de formulários.

| Action               | Recebe                       | O que faz                                                                               |
| -------------------- | ---------------------------- | --------------------------------------------------------------------------------------- |
| `giveConsentAction`  | Token                        | Registra o aceite, com a versão do texto.                                               |
| `saveAnswerAction`   | Token, id da questão e valor | Salva uma resposta: de 1,0 a 5,0 em décimos, ou o comentário.                           |
| `submitSurveyAction` | Token                        | Envia as respostas, que ficam travadas, e manda a confirmação com a cópia ao professor. |

Os motivos de falha são `unavailable` (link inválido, trocado, cancelado, rodada encerrada ou escola suspensa), `rate_limited`, `consent_required`, `invalid_answer` e `incomplete`. O limite é de 600 chamadas por minuto por IP e 240 respostas salvas por minuto por convite.

## Como criar uma nova

1. Escreva a regra no `service.ts` do módulo, recebendo o `schoolId` como parâmetro.
2. Crie a action em `actions.ts`, com `"use server"`. A primeira linha chama o guard, depois vem a validação com o schema do módulo, e por fim o service dentro de `try`, com os erros convertidos como nas actions vizinhas.
3. Teste em `actions.integration.test.ts`, incluindo quem não entrou, quem não tem permissão e o acesso a dados de outra escola.
4. Acrescente a action neste documento.

Uma rota nova só vale a pena quando a resposta não é uma tela nem um formulário, como um arquivo para baixar. Ela segue os mesmos passos e usa `fileResponse` e `notFoundResponse`, de `src/lib/download.ts`.
