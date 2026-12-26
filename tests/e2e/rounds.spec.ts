import { expect, test, type Page } from "@playwright/test";
import { extractLink, readEmails } from "../support/emails";
import { createManager, createTeachers, testDb } from "../support/factories";
import { expectNoAccessibilityViolations, signIn } from "./helpers";

const FURTHER_DEADLINE = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);

test.beforeEach(async () => {
  await testDb.rateLimit.deleteMany();
});

test.afterAll(async () => {
  await testDb.$disconnect();
});

async function setup(page: Page, teacherCount = 3) {
  const manager = await createManager({ schoolName: "Escola das Rodadas" });
  const teachers = await createTeachers(manager.school.id, teacherCount);
  await signIn(page, manager.user.email, manager.password);
  await expect(page).toHaveURL(/\/painel$/);
  return { ...manager, teachers };
}

async function sendRound(page: Page, teacherCount: number, title = "Início do semestre") {
  await page.goto("/rodadas/nova");
  await page.getByLabel("Título (opcional)").fill(title);
  await page.getByRole("button", { name: "Selecionar todos" }).click();
  await page.getByRole("button", { name: /^Enviar para/ }).click();
  await expect(page.getByText("Envio concluído")).toBeVisible();
  await expect(page).toHaveURL(/\/rodadas\/[^/?]+\?aba=professores$/);
  await expect(page.getByText(`0 de ${teacherCount} responderam`)).toBeVisible();
}

function emailsTo(address: string) {
  return readEmails().filter((email) => email.to === address);
}

function linkIn(text: string | undefined) {
  return extractLink(String(text), /http\S+\/q\/\S+/);
}

test("cria uma rodada, envia os convites e o link funciona", async ({ page }) => {
  const { teachers } = await setup(page);

  await page.getByRole("link", { name: "Rodadas" }).first().click();
  await expect(page).toHaveURL(/\/rodadas$/);
  await expect(page.getByText("Nenhuma rodada ainda.")).toBeVisible();
  await expectNoAccessibilityViolations(page);

  await page.getByRole("link", { name: "Nova rodada" }).click();
  await expect(page.getByRole("button", { name: "Enviar", exact: true })).toBeDisabled();
  await expectNoAccessibilityViolations(page);

  await page.getByLabel("Título (opcional)").fill("Início do semestre");
  await page.getByLabel("Mensagem da escola (opcional)").fill("Contamos com você!");
  await page.getByRole("button", { name: "Selecionar todos" }).click();
  await expect(page.getByText("3 professores selecionados")).toBeVisible();
  await page.getByRole("button", { name: "Enviar para 3 professores" }).click();

  await expect(page.getByText("Envio concluído: 3 e-mails enviados.")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Rodada 1 · Início do semestre");
  await expect(page.getByText("0 de 3 responderam (0%)")).toBeVisible();
  await expectNoAccessibilityViolations(page);

  const [invitation] = emailsTo(teachers[0]?.email as string);
  expect(invitation?.text).toContain("Escola das Rodadas");
  expect(invitation?.text).toContain("Contamos com você!");

  await page.goto(linkIn(invitation?.text));
  await expect(page.getByRole("heading", { name: "Questionário TPACK.xs" })).toBeVisible();
  await expect(page.getByText("Convite de Escola das Rodadas")).toBeVisible();
});

test("selecionar professores por filtro envia só para os escolhidos", async ({ page }) => {
  const { teachers } = await setup(page);

  await page.goto("/rodadas/nova");
  // Sem esperar: o filtro precisa valer mesmo se digitado antes de a página ficar interativa.
  await page.getByLabel("Filtrar por nome ou e-mail").fill(String(teachers[1]?.email));
  await expect(page.getByText(String(teachers[0]?.email))).toBeHidden();
  await page.getByRole("button", { name: "Selecionar os filtrados (1)" }).click();
  await page.getByLabel("Filtrar por nome ou e-mail").fill("");
  await expect(page.getByText("1 professor selecionado", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Enviar para 1 professor" }).click();

  await expect(page.getByText("Envio concluído: 1 e-mail enviado.")).toBeVisible();
  expect(emailsTo(String(teachers[1]?.email))).toHaveLength(1);
  expect(emailsTo(String(teachers[0]?.email))).toHaveLength(0);
});

test("escolhe professores por área e etapa", async ({ page }) => {
  const { teachers } = await setup(page, 4);
  const [math, mathHigh, languages] = teachers;
  const group = (id: string | undefined, data: object) =>
    testDb.teacher.update({ where: { id }, data });
  await group(math?.id, { area: "MATHEMATICS", stage: "ELEMENTARY_LATE" });
  await group(mathHigh?.id, { area: "MATHEMATICS", stage: "HIGH_SCHOOL" });
  await group(languages?.id, { area: "LANGUAGES", stage: "HIGH_SCHOOL" });

  await page.goto("/rodadas/nova");
  await page.getByLabel("Área").selectOption({ label: "Matemática" });
  await page.getByRole("button", { name: "Selecionar os filtrados (2)" }).click();
  await page.getByLabel("Etapa").selectOption({ label: "Ensino Médio" });
  await expect(page.getByText("2 professores selecionados, 1 fora deste filtro")).toBeVisible();
  await page.getByRole("button", { name: "Desmarcar os filtrados" }).click();
  await expect(page.getByText("1 professor selecionado, 1 fora deste filtro")).toBeVisible();

  await page.getByLabel("Área").selectOption({ label: "Não informada" });
  await expect(page.getByText("Nenhum professor encontrado com esses filtros.")).toBeVisible();
  await expectNoAccessibilityViolations(page);

  await page.getByRole("button", { name: "Enviar para 1 professor" }).click();
  await expect(page.getByText("Envio concluído: 1 e-mail enviado.")).toBeVisible();
  expect(emailsTo(String(math?.email))).toHaveLength(1);
  expect(emailsTo(String(mathHigh?.email))).toHaveLength(0);
});

test("repete uma rodada com os mesmos professores e a mesma mensagem", async ({ page }) => {
  const { school, teachers } = await setup(page, 3);
  const [archived, kept] = teachers;
  await page.goto("/rodadas/nova");
  await page.getByLabel("Título (opcional)").fill("Início do ano");
  await page.getByLabel("Mensagem da escola (opcional)").fill("Contamos com você!");
  await page.getByRole("button", { name: "Selecionar todos" }).click();
  await page.getByRole("button", { name: /^Enviar para/ }).click();
  await expect(page.getByText("Envio concluído")).toBeVisible();

  await testDb.teacher.update({ where: { id: archived?.id }, data: { archivedAt: new Date() } });
  const [newcomer] = await createTeachers(school.id, 1);
  await testDb.teacher.update({ where: { id: newcomer?.id }, data: { name: "Pessoa Nova" } });

  await page.getByRole("link", { name: "Repetir rodada" }).click();
  await expect(
    page.getByText("Os professores, a mensagem e os lembretes vieram de Rodada 1 · Início do ano."),
  ).toBeVisible();
  await expect(page.getByText("1 professor ficou de fora")).toBeVisible();
  await expect(page.getByText("1 professor cadastrado não participou dela")).toBeVisible();
  await expect(page.getByLabel("Título (opcional)")).toHaveValue("");
  await expect(page.getByLabel("Mensagem da escola (opcional)")).toHaveValue("Contamos com você!");
  await expect(page.getByLabel(new RegExp(String(kept?.name)))).toBeChecked();
  await expect(page.getByLabel(/Pessoa Nova/)).not.toBeChecked();
  await expectNoAccessibilityViolations(page);
  // Abrir a cópia não cria nada: só salvar ou enviar.
  expect(await testDb.round.count({ where: { schoolId: school.id } })).toBe(1);

  await page.getByRole("button", { name: "Enviar para 2 professores" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Rodada 2");
  await expect(page.getByText("Envio concluído: 2 e-mails enviados.")).toBeVisible();
  expect(emailsTo(String(kept?.email))).toHaveLength(2);
  expect(emailsTo(String(newcomer?.email))).toHaveLength(0);
});

test("liga e desliga os lembretes automáticos", async ({ page }) => {
  await setup(page, 1);

  await page.goto("/rodadas/nova");
  await expect(page.getByLabel("Enviar lembretes automáticos")).toBeChecked();
  await page.getByLabel("Enviar lembretes automáticos").uncheck();
  await page.getByRole("button", { name: "Selecionar todos" }).click();
  await page.getByRole("button", { name: /^Enviar para/ }).click();
  await expect(page.getByText("Envio concluído")).toBeVisible();

  await expect(
    page.getByRole("heading", { name: "Lembretes automáticos desativados" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Ativar lembretes automáticos" }).click();
  await expect(page.getByRole("heading", { name: "Lembretes automáticos ativados" })).toBeVisible();
  await expect(page.getByText(/O próximo sai em \d{2}\/\d{2}\/\d{4}, pela manhã/)).toBeVisible();
  await expectNoAccessibilityViolations(page);

  await page.getByRole("button", { name: "Desativar lembretes automáticos" }).click();
  await expect(
    page.getByRole("heading", { name: "Lembretes automáticos desativados" }),
  ).toBeVisible();
});

test("salva rascunho, edita, envia depois ou exclui", async ({ page }) => {
  const { teachers } = await setup(page, 2);

  await page.goto("/rodadas/nova");
  await page.getByLabel("Título (opcional)").fill("Rascunho de teste");
  await page.getByLabel(new RegExp(String(teachers[0]?.name))).check();
  await page.getByRole("button", { name: "Salvar rascunho" }).click();

  await expect(page.getByText("Rascunho salvo. Nenhum e-mail foi enviado.")).toBeVisible();
  expect(emailsTo(String(teachers[0]?.email))).toHaveLength(0);

  await page.getByRole("link", { name: /Rascunho de teste/ }).click();
  await expect(page).toHaveURL(/\/editar$/);
  await expect(page.getByLabel(new RegExp(String(teachers[0]?.name)))).toBeChecked();
  await expectNoAccessibilityViolations(page);

  await page.getByRole("button", { name: "Excluir rascunho" }).click();
  await page.getByRole("button", { name: "Confirmar exclusão do rascunho" }).click();
  await expect(page.getByText("Rascunho excluído.")).toBeVisible();
  await expect(page.getByText("Rascunho de teste")).toHaveCount(0);
});

test("valida a data de encerramento", async ({ page }) => {
  await setup(page);

  await page.goto("/rodadas/nova");
  await page.getByLabel("Data de encerramento").fill("2020-01-01");
  await page.getByRole("button", { name: "Selecionar todos" }).click();
  await page.getByRole("button", { name: /^Enviar para/ }).click();

  await expect(page.getByText("Escolha uma data de hoje em diante.")).toBeVisible();
  await expect(page.getByLabel("Título (opcional)")).toBeVisible();
  await expect(page.getByText("3 professores selecionados")).toBeVisible();
});

test("o reenvio invalida o link anterior", async ({ page }) => {
  const { teachers } = await setup(page, 1);
  await sendRound(page, 1);
  const address = String(teachers[0]?.email);
  const oldLink = linkIn(emailsTo(address)[0]?.text);
  const roundUrl = page.url();

  await page.getByRole("button", { name: `Reenviar para ${teachers[0]?.name}` }).click();
  await expect(page.getByText("Novo link enviado.")).toBeVisible();

  const newLink = linkIn(emailsTo(address).at(-1)?.text);
  expect(newLink).not.toBe(oldLink);

  await page.goto(oldLink);
  await expect(page.getByRole("heading", { name: "Este link foi substituído" })).toBeVisible();
  await page.goto(newLink);
  await expect(page.getByRole("heading", { name: "Questionário TPACK.xs" })).toBeVisible();
  await page.goto(roundUrl);
});

test("reenviar a quem já respondeu pede confirmação", async ({ page }) => {
  const { teachers } = await setup(page, 1);
  await sendRound(page, 1);
  await testDb.submission.create({
    data: {
      invitation: {
        connect: {
          id: (await testDb.invitation.findFirstOrThrow({ where: { teacherId: teachers[0]?.id } }))
            .id,
        },
      },
      status: "SUBMITTED",
      submittedAt: new Date(),
    },
  });
  await page.reload();

  await expect(page.getByText("1 de 1 responderam (100%)")).toBeVisible();
  await expect(page.getByRole("button", { name: /Cancelar convite/ })).toHaveCount(0);
  await page.getByRole("button", { name: `Reenviar para ${teachers[0]?.name}` }).click();
  await expect(page.getByText("a resposta anterior continua valendo")).toBeVisible();
  await page.getByRole("button", { name: "Confirmar novo envio" }).click();

  await expect(page.getByText("Nova resposta pedida")).toBeVisible();
  await expect(page.getByText("1 de 1 responderam (100%)")).toBeVisible();
});

test("lembra só os pendentes, com o mesmo link, e não duas vezes seguidas", async ({ page }) => {
  const { teachers } = await setup(page, 2);
  await sendRound(page, 2);
  const [answered, pending] = teachers;
  await testDb.submission.create({
    data: {
      invitation: {
        connect: {
          id: (await testDb.invitation.findFirstOrThrow({ where: { teacherId: answered?.id } })).id,
        },
      },
      status: "SUBMITTED",
      submittedAt: new Date(),
    },
  });
  await page.reload();
  const firstLink = linkIn(emailsTo(String(pending?.email))[0]?.text);

  await page.getByRole("button", { name: "Lembrar pendentes" }).click();
  await expect(page.getByText("Envio concluído: 1 e-mail enviado.")).toBeVisible();
  await expect(page.getByText("Último lembrete:")).toBeVisible();

  const reminder = emailsTo(String(pending?.email)).at(-1);
  expect(reminder?.subject).toContain("Lembrete");
  expect(linkIn(reminder?.text)).toBe(firstLink);
  expect(emailsTo(String(answered?.email))).toHaveLength(1);

  await page.getByRole("button", { name: "Lembrar pendentes" }).click();
  await expect(page.getByText("há menos de uma hora")).toBeVisible();
});

test("cancela um convite e adiciona de novo", async ({ page }) => {
  const { teachers } = await setup(page, 2);
  await sendRound(page, 2);
  const target = teachers[0];
  const oldLink = linkIn(emailsTo(String(target?.email))[0]?.text);
  const roundUrl = page.url();

  await page.getByRole("button", { name: `Cancelar convite de ${target?.name}` }).click();
  await page.getByRole("button", { name: "Confirmar cancelamento" }).click();
  await expect(page.getByText("0 de 1 responderam")).toBeVisible();
  await expect(page.getByText("Convite cancelado")).toBeVisible();

  await page.goto(oldLink);
  await expect(page.getByRole("heading", { name: "Convite cancelado" })).toBeVisible();
  await page.goto(roundUrl);

  await page.getByRole("button", { name: "Adicionar professores" }).click();
  await page.getByLabel(new RegExp(String(target?.name))).check();
  await page.getByRole("button", { name: "Adicionar e enviar convite" }).click();

  await expect(page.getByText("Envio concluído: 1 e-mail enviado.")).toBeVisible();
  await expect(page.getByText("0 de 2 responderam")).toBeVisible();
});

test("encerra, o link deixa de valer, e prorrogar reabre", async ({ page }) => {
  const { teachers } = await setup(page, 1);
  await sendRound(page, 1);
  const link = linkIn(emailsTo(String(teachers[0]?.email))[0]?.text);
  const roundUrl = page.url();

  await page.getByRole("button", { name: "Encerrar rodada" }).click();
  await page.getByRole("button", { name: "Confirmar encerramento" }).click();
  await expect(page.getByText("Rodada encerrada.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Lembrar pendentes" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Reenviar para/ })).toHaveCount(0);

  await page.goto(link);
  await expect(page.getByRole("heading", { name: "Prazo encerrado" })).toBeVisible();

  await page.goto(roundUrl);
  // Mudar a data precisa manter o aviso na tela. O aviso de encerramento já não vale mais.
  await page.getByLabel("Reabrir até").fill(FURTHER_DEADLINE);
  await page.getByRole("button", { name: "Reabrir" }).click();
  await expect(page.getByText("A rodada está aberta.")).toBeVisible();

  await page.getByRole("button", { name: "Encerrar rodada" }).click();
  await page.getByRole("button", { name: "Confirmar encerramento" }).click();
  await expect(page.getByText("Rodada encerrada.")).toBeVisible();
  await expect(page.getByText("A rodada está aberta.")).toHaveCount(0);

  await page.getByRole("button", { name: "Reabrir" }).click();
  await expect(page.getByText("A rodada está aberta.")).toBeVisible();
  await expect(page.getByText("Rodada encerrada.")).toHaveCount(0);
  await page.goto(link);
  await expect(page.getByRole("heading", { name: "Questionário TPACK.xs" })).toBeVisible();
});

test("um envio interrompido pode ser retomado", async ({ page }) => {
  const { teachers } = await setup(page, 2);
  await page.goto("/rodadas/nova");
  await page.getByRole("button", { name: "Salvar rascunho" }).click();
  await expect(page.getByText("Rascunho salvo.")).toBeVisible();

  const { user, school } = await testDb.schoolMember.findFirstOrThrow({
    where: { schoolId: teachers[0]?.schoolId },
    include: { user: true, school: true },
  });
  const round = await testDb.round.findFirstOrThrow({ where: { schoolId: school.id } });
  await testDb.invitation.createMany({
    data: teachers.map((teacher) => ({
      roundId: round.id,
      schoolId: school.id,
      teacherId: teacher.id,
    })),
  });
  await testDb.round.update({ where: { id: round.id }, data: { status: "OPEN", number: 1 } });
  const invitations = await testDb.invitation.findMany({
    where: { roundId: round.id },
    include: { teacher: true },
  });
  await testDb.emailOutbox.createMany({
    data: invitations.map((invitation) => ({
      type: "ROUND_INVITATION" as const,
      schoolId: school.id,
      invitationId: invitation.id,
      recipient: String(invitation.teacher?.email),
      payload: {
        schoolName: school.name,
        closesAt: round.closesAt.toISOString(),
        message: null,
        replyTo: user.email,
      },
    })),
  });

  await page.goto(`/rodadas/${round.id}`);
  await expect(page.getByText("2 e-mails aguardam envio.")).toBeVisible();
  await page.getByRole("button", { name: "Continuar envio" }).click();

  await expect(page.getByText("Envio concluído: 2 e-mails enviados.")).toBeVisible();
});

test("link falso é recusado, sem revelar dados", async ({ page }) => {
  await page.goto("/q/falso.abc");

  await expect(page.getByRole("heading", { name: "Link inválido" })).toBeVisible();
  await expectNoAccessibilityViolations(page);
});

test("um gestor não vê rodada de outra escola", async ({ page }) => {
  const other = await createManager({ schoolName: "Outra Escola" });
  const round = await testDb.round.create({
    data: {
      schoolId: other.school.id,
      instrumentId: (await testDb.instrument.findFirstOrThrow()).id,
      closesAt: new Date(Date.now() + 86_400_000),
      title: "Rodada Secreta",
    },
  });
  await setup(page, 1);

  await page.goto("/rodadas");
  await expect(page.getByText("Rodada Secreta")).toHaveCount(0);

  for (const path of [`/rodadas/${round.id}`, `/rodadas/${round.id}/editar`]) {
    const response = await page.goto(path);
    expect(response?.status()).toBe(404);
  }
});
