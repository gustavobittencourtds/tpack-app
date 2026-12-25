import { expect, test, type Page } from "@playwright/test";
import { createManager, createTeachers, testDb } from "../support/factories";
import { expectNoAccessibilityViolations, signIn } from "./helpers";

test.beforeEach(async () => {
  await testDb.rateLimit.deleteMany();
});

test.afterAll(async () => {
  await testDb.$disconnect();
});

/** Rodada com dois professores que responderam 3,0 e 3,2, como na Figura A.13 do artigo. */
async function seedRound(options: { closed?: boolean } = {}) {
  const manager = await createManager({ schoolName: "Escola dos Relatórios" });
  const teachers = await createTeachers(manager.school.id, 3);
  await testDb.teacher.update({
    where: { id: teachers[0]?.id },
    data: { name: "Ana Lima", area: "MATHEMATICS" },
  });
  await testDb.teacher.update({ where: { id: teachers[1]?.id }, data: { name: "Bruno Costa" } });
  const instrument = await testDb.instrument.findUniqueOrThrow({
    where: { key: "tpack-xs-v1" },
    include: { sections: { include: { questions: true } } },
  });
  const round = await testDb.round.create({
    data: {
      schoolId: manager.school.id,
      instrumentId: instrument.id,
      number: 1,
      title: "Início do semestre",
      status: options.closed ? "CLOSED" : "OPEN",
      openedAt: new Date(),
      closesAt: new Date(Date.now() + 7 * 86_400_000),
    },
  });
  const questions = instrument.sections.flatMap((section) => section.questions);

  for (const [index, teacher] of teachers.entries()) {
    const invitation = await testDb.invitation.create({
      data: {
        roundId: round.id,
        schoolId: manager.school.id,
        teacherId: teacher.id,
        area: index === 0 ? "MATHEMATICS" : null,
      },
    });
    if (index === 2) continue;
    const submission = await testDb.submission.create({
      data: {
        invitationId: invitation.id,
        status: "SUBMITTED",
        submittedAt: new Date(),
        consentAt: new Date(),
      },
    });
    await testDb.answer.createMany({
      data: questions.map((question) =>
        question.type === "TEXT"
          ? {
              submissionId: submission.id,
              questionId: question.id,
              textValue: `Comentário ${index + 1}`,
            }
          : {
              submissionId: submission.id,
              questionId: question.id,
              scaleValue: index === 0 ? "3.0" : "3.2",
            },
      ),
    });
  }

  return { ...manager, round, teachers };
}

async function signInAs(page: Page, email: string, password: string) {
  await signIn(page, email, password);
  await expect(page).toHaveURL(/\/painel$/);
}

test("o relatório mostra estatísticas, interpretações e sugestões por questão", async ({
  page,
}) => {
  const { user, password, round } = await seedRound();
  await signInAs(page, user.email, password);
  await page.goto(`/rodadas/${round.id}`);

  await expect(page.getByRole("heading", { name: "Resultados" })).toBeVisible();
  await expect(page.getByText("Resultado parcial")).toBeVisible();
  await expect(page.getByText("Calculado sobre 2 respostas")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Dimensões do TPACK" })).toBeVisible();
  await expect(page.getByText("Abaixo de 3,5").first()).toBeVisible();
  await expect(page.getByText("Comentário 1")).toBeVisible();
  await expectNoAccessibilityViolations(page);

  const question = page
    .getByText("Posso adaptar minha abordagem de ensino", { exact: false })
    .first();
  await question.click();

  const details = page.locator("details[open]").first();
  await expect(details.getByText("3,10").first()).toBeVisible();
  await expect(details.getByText("0,10")).toBeVisible();
  await expect(details.getByText("3,00 e 3,20")).toBeVisible();
  await expect(details.getByText("3,23%")).toBeVisible();
  await expect(
    details.getByText("Uma média baixa indica que o grupo não se sente confiante."),
  ).toBeVisible();
  await expect(
    details.getByText("Considere oferecer treinamentos ou suporte", { exact: false }),
  ).toBeVisible();
  await expectNoAccessibilityViolations(page);
});

test("o filtro por área recalcula e mostra a contagem", async ({ page }) => {
  const { user, password, round } = await seedRound();
  await signInAs(page, user.email, password);
  await page.goto(`/rodadas/${round.id}`);

  await page.getByLabel("Área").selectOption({ label: "Matemática" });
  await page.getByRole("button", { name: "Filtrar" }).click();

  await expect(page).toHaveURL(/area=MATHEMATICS/);
  await expect(page.getByText("Calculado sobre 1 resposta de 2")).toBeVisible();
  await expect(page.getByText("Com poucas respostas", { exact: false })).toBeVisible();
});

test("exporta CSV e PDF da rodada", async ({ page }) => {
  const { user, password, round } = await seedRound({ closed: true });
  await signInAs(page, user.email, password);
  await page.goto(`/rodadas/${round.id}`);
  await expect(page.getByText("Resultado parcial")).toHaveCount(0);

  const csvDownload = page.waitForEvent("download");
  await page.getByRole("link", { name: "CSV de estatísticas" }).click();
  const csv = await (await csvDownload).createReadStream();
  const text = (await csv.toArray()).map(String).join("");
  expect(text).toContain("Dimensão;Questão;Respostas;Média");
  expect(text).toContain(";2;3,10;0,10;3,10;3,00 e 3,20;0,20;3,23");

  const answersDownload = page.waitForEvent("download");
  await page.getByRole("link", { name: "CSV de respostas" }).click();
  const answers = (await (await (await answersDownload).createReadStream()).toArray())
    .map(String)
    .join("");
  expect(answers).toContain("Ana Lima;");
  expect(answers).toContain("Bruno Costa;");

  const pdfDownload = page.waitForEvent("download");
  await page.getByRole("link", { name: "Exportar PDF" }).click();
  const pdf = Buffer.concat(await (await (await pdfDownload).createReadStream()).toArray());
  expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
});

test("a página do professor mostra o histórico e exporta", async ({ page }) => {
  const { user, password, round, teachers } = await seedRound();
  await signInAs(page, user.email, password);
  await page.goto(`/rodadas/${round.id}`);

  await page.getByRole("link", { name: "Ana Lima" }).click();
  await expect(page).toHaveURL(new RegExp(`/professores/${teachers[0]?.id}$`));
  await expect(page.getByRole("heading", { name: "Ana Lima" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Rodada 1 · Início do semestre" })).toBeVisible();
  await expect(page.getByText("Respondeu em")).toBeVisible();
  await expectNoAccessibilityViolations(page);

  await page.getByText("Ver todas as respostas").click();
  await expect(page.getByText("Comentário 1")).toBeVisible();

  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Exportar CSV" }).click();
  const text = (await (await (await download).createReadStream()).toArray()).map(String).join("");
  expect(text).toContain("Rodada;Enviado em;Situação;Seção;Questão;Resposta");
  expect(text).toContain(";3,0");
});

test("compara rodadas por construto", async ({ page }) => {
  const { user, password, school, round, teachers } = await seedRound({ closed: true });
  const second = await testDb.round.create({
    data: {
      schoolId: school.id,
      instrumentId: round.instrumentId,
      number: 2,
      status: "OPEN",
      openedAt: new Date(),
      closesAt: new Date(Date.now() + 86_400_000),
    },
  });
  const invitation = await testDb.invitation.create({
    data: { roundId: second.id, schoolId: school.id, teacherId: String(teachers[0]?.id) },
  });
  const submission = await testDb.submission.create({
    data: { invitationId: invitation.id, status: "SUBMITTED", submittedAt: new Date() },
  });
  const questions = await testDb.question.findMany({
    where: { type: "SCALE", section: { instrumentId: round.instrumentId } },
  });
  await testDb.answer.createMany({
    data: questions.map((question) => ({
      submissionId: submission.id,
      questionId: question.id,
      scaleValue: "4.1",
    })),
  });

  await signInAs(page, user.email, password);
  await page.goto("/rodadas");
  await page.getByRole("link", { name: "Comparar rodadas" }).click();
  await page.getByLabel("Rodada 1 · Início do semestre").check();
  await page.getByLabel("Rodada 2", { exact: true }).check();
  await page.getByRole("button", { name: "Comparar" }).click();

  await expect(page.getByRole("heading", { name: "Notas por construto" })).toBeVisible();
  // Rodada 1: média 3,10. Rodada 2: 4,10. Diferença de +1,00 em cada construto.
  await expect(page.getByText("+1,00").first()).toBeVisible();
  await expect(page.getByText("+1,00")).toHaveCount(7);
  await expectNoAccessibilityViolations(page);
});

test("exportações e páginas de outra escola não ficam acessíveis", async ({ page }) => {
  const { round, teachers } = await seedRound();
  const intruder = await createManager({ schoolName: "Outra Escola" });
  await signInAs(page, intruder.user.email, intruder.password);

  for (const path of [
    `/rodadas/${round.id}/exportar/estatisticas.csv`,
    `/rodadas/${round.id}/exportar/respostas.csv`,
    `/rodadas/${round.id}/exportar/relatorio.pdf`,
    `/professores/${teachers[0]?.id}/exportar/respostas.csv`,
    `/professores/${teachers[0]?.id}/exportar/respostas.pdf`,
  ]) {
    const response = await page.request.get(path);
    expect(response.status(), path).toBe(404);
    expect(await response.text()).not.toContain("Ana Lima");
  }

  const pageResponse = await page.goto(`/professores/${teachers[0]?.id}`);
  expect(pageResponse?.status()).toBe(404);
});

test("cada exportação fica registrada, com quem baixou", async ({ page }) => {
  const { round, teachers, user, password } = await seedRound();
  await signInAs(page, user.email, password);

  for (const path of [
    `/rodadas/${round.id}/exportar/respostas.csv`,
    `/professores/${teachers[0]?.id}/exportar/respostas.pdf`,
    `/rodadas/${round.id}/exportar/desconhecido.csv`,
  ]) {
    await page.request.get(path);
  }

  const log = await testDb.auditLog.findMany({
    where: { action: "DATA_EXPORTED", actorUserId: user.id },
    orderBy: { createdAt: "asc" },
  });
  expect(log.map(({ metadata }) => metadata)).toEqual([
    { file: "respostas.csv", roundId: round.id },
    { file: "respostas.pdf", teacherId: teachers[0]?.id },
  ]);
});

test("exportação sem login leva ao login", async ({ page }) => {
  const { round } = await seedRound();

  const response = await page.request.get(`/rodadas/${round.id}/exportar/respostas.csv`, {
    maxRedirects: 0,
  });

  expect(response.status()).toBe(307);
  expect(response.headers().location).toContain("/entrar");
});
