import { expect, test, type Locator, type Page } from "@playwright/test";
import { createInvitationToken } from "@/modules/invitations/token";
import { readEmails } from "../support/emails";
import { createOpenInvitation, testDb } from "../support/factories";
import { expectNoAccessibilityViolations } from "./helpers";

test.beforeEach(async () => {
  await testDb.rateLimit.deleteMany();
});

test.afterAll(async () => {
  await testDb.$disconnect();
});

async function setup(page: Page) {
  const context = await createOpenInvitation({ schoolName: "Escola do Questionário" });
  const url = `/q/${createInvitationToken(context.invitation.id, 1)}`;
  await page.goto(url);
  return { ...context, url };
}

async function acceptConsent(page: Page) {
  await page.getByRole("button", { name: "Aceito e quero começar" }).click();
  await expect(page.getByText("Seção 1 de 9")).toBeVisible();
}

/** Cria o preenchimento com as respostas já salvas, para ir direto às telas seguintes. */
async function seedDraft(
  context: Awaited<ReturnType<typeof createOpenInvitation>>,
  value = "3.7",
  answeredCount = context.scaleQuestions.length,
) {
  const submission = await testDb.submission.create({
    data: {
      invitationId: context.invitation.id,
      consentAt: new Date(),
      consentVersion: "teste",
    },
  });
  await testDb.answer.createMany({
    data: context.scaleQuestions.slice(0, answeredCount).map((question) => ({
      submissionId: submission.id,
      questionId: question.id,
      scaleValue: value,
    })),
  });
  return submission;
}

/** Toca na barra na posição indicada, com o toque quando o perfil tem tela sensível. */
async function touchScale(page: Page, questionId: string, ratio: number) {
  const scale = page.getByTestId(`escala-${questionId}`);
  const slider = page.locator(`[id="${questionId}"]`);
  const hasTouch = await page.evaluate(() => navigator.maxTouchPoints > 0);

  // A tela rola para o topo ao trocar de seção. Se o toque vier nesse instante, tenta de novo,
  // como uma pessoa faria ao ver que a barra não respondeu.
  await expect(async () => {
    // No centro, para o rodapé fixo não cobrir a barra.
    await scale.evaluate((element) => element.scrollIntoView({ block: "center" }));
    const box = await scale.boundingBox();
    if (!box) throw new Error("Barra não encontrada");
    const padding = 14;
    const x = box.x + padding + (box.width - padding * 2) * ratio;
    const y = box.y + box.height / 2;

    if (hasTouch) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);

    await expect(slider).not.toHaveAttribute("aria-valuetext", "Sem resposta", { timeout: 500 });
  }).toPass();
}

/** Aperta o botão como no aparelho: no Android, tocar também dá foco ao botão. */
async function press(page: Page, name: string) {
  const button = page.getByRole("button", { name, exact: true });
  if (test.info().project.use.hasTouch) await button.tap();
  else await button.click();
}

/** Espera a rolagem terminar e devolve a posição do elemento na tela. */
async function settledTop(locator: Locator) {
  let previous = Number.NaN;
  await expect
    .poll(
      async () => {
        const top = await locator.evaluate((element) =>
          Math.round(element.getBoundingClientRect().top),
        );
        const isSettled = top === previous;
        previous = top;
        return isSettled;
      },
      { intervals: [250] },
    )
    .toBe(true);
  return previous;
}

/** Confere se a questão aparece inteira, sem nenhuma parte atrás do rodapé fixo. */
async function expectQuestionFullyVisible(page: Page, questionId: string) {
  const card = page.locator("section", { has: page.getByTestId(`escala-${questionId}`) });
  await settledTop(card);
  const position = await card.evaluate((element) => ({
    top: element.getBoundingClientRect().top,
    bottom: element.getBoundingClientRect().bottom,
    footerTop: document.querySelector("footer")?.getBoundingClientRect().top ?? 0,
  }));
  expect(position.top).toBeGreaterThanOrEqual(0);
  expect(position.bottom).toBeLessThanOrEqual(position.footerTop);
}

async function savedValue(invitationId: string, questionId: string) {
  const answer = await testDb.answer.findFirst({
    where: { questionId, submission: { invitationId } },
  });
  return answer ? String(answer.scaleValue) : null;
}

test("a primeira tela explica o uso dos dados e registra o aceite", async ({ page }) => {
  const context = await setup(page);

  await expect(page.getByRole("heading", { name: "Questionário TPACK.xs" })).toBeVisible();
  await expect(page.getByText("Convite de Escola do Questionário")).toBeVisible();
  await expect(page.getByText("aproximadamente 8 minutos")).toBeVisible();
  await expect(page.getByText(/respostas individuais, identificadas/)).toBeVisible();
  await expect(page.getByText(context.user.email)).toBeVisible();
  await expectNoAccessibilityViolations(page);

  const before = await testDb.submission.count({ where: { invitationId: context.invitation.id } });
  expect(before).toBe(0);

  await acceptConsent(page);

  const submission = await testDb.submission.findFirstOrThrow({
    where: { invitationId: context.invitation.id },
  });
  expect(submission.consentAt).not.toBeNull();
  expect(submission.consentVersion).toBeTruthy();
});

test("o slider começa sem valor, e tocar na barra define e salva", async ({ page }) => {
  const context = await setup(page);
  await acceptConsent(page);
  await expectNoAccessibilityViolations(page);

  const [first, second] = context.scaleQuestions;
  const slider = page.getByRole("slider", { name: String(first?.text) });
  await expect(slider).toHaveAttribute("aria-valuetext", "Sem resposta");
  // Sem resposta, a tela explica o que fazer, e não há botão que não responda.
  await expect(
    page
      .getByText(/(Toque|Clique) na barra ou em um número/)
      .locator("visible=true")
      .first(),
  ).toBeVisible();
  await expect(page.getByText("Depois, ajuste de 0,1 em 0,1 com − e +").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Aumentar 0,1" })).toHaveCount(0);
  await expect(page.getByText("Faltam 4 respostas nesta seção")).toBeVisible();
  expect(await savedValue(context.invitation.id, String(first?.id))).toBeNull();

  await touchScale(page, String(first?.id), 0.75);

  await expect(slider).toHaveAttribute("aria-valuetext", "4,0");
  await expect(page.getByText("Salvo automaticamente")).toBeVisible();
  await expect.poll(() => savedValue(context.invitation.id, String(first?.id))).toBe("4");
  expect(await savedValue(context.invitation.id, String(second?.id))).toBeNull();
  await expect(page.getByText("Faltam 3 respostas nesta seção")).toBeVisible();
});

test("os botões ajustam de 0,1 em 0,1", async ({ page }) => {
  const context = await setup(page);
  await acceptConsent(page);
  const first = context.scaleQuestions[0];
  const slider = page.getByRole("slider", { name: String(first?.text) });

  await touchScale(page, String(first?.id), 0.5);
  await expect(slider).toHaveAttribute("aria-valuetext", "3,0");

  await page.getByRole("button", { name: "Aumentar 0,1" }).first().click();
  await page.getByRole("button", { name: "Aumentar 0,1" }).first().click();
  await page.getByRole("button", { name: "Diminuir 0,1" }).first().click();

  await expect(slider).toHaveAttribute("aria-valuetext", "3,1");
  await expect.poll(() => savedValue(context.invitation.id, String(first?.id))).toBe("3.1");
});

test("tocar num número marca o inteiro, e os décimos se ajustam depois", async ({ page }) => {
  const context = await setup(page);
  await acceptConsent(page);
  const first = context.scaleQuestions[0];
  const slider = page.getByRole("slider", { name: String(first?.text) });
  const question = page.getByTestId(`escala-${first?.id}`).locator("..");

  await question.getByRole("button", { name: "Marcar 4,0" }).click();
  await expect(slider).toHaveAttribute("aria-valuetext", "4,0");
  await expect(question.getByRole("button", { name: "Marcar 4,0" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  await question.getByRole("button", { name: "Diminuir 0,1" }).click();
  await expect(slider).toHaveAttribute("aria-valuetext", "3,9");
  await expect(question.getByRole("button", { name: "Marcar 4,0" })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await expect.poll(() => savedValue(context.invitation.id, String(first?.id))).toBe("3.9");
});

test("rolar a página passando pela barra não grava resposta", async ({ page }) => {
  const context = await setup(page);
  await acceptConsent(page);
  const first = context.scaleQuestions[0];
  const scale = page.getByTestId(`escala-${first?.id}`);

  // É o que o navegador faz quando assume o gesto para rolar: início seguido de cancelamento.
  await scale.evaluate((element) => {
    const { left, top, width, height } = element.getBoundingClientRect();
    const init = {
      bubbles: true,
      pointerId: 7,
      pointerType: "touch",
      button: 0,
      clientX: left + width / 2,
      clientY: top + height / 2,
    };
    element.dispatchEvent(new PointerEvent("pointerdown", init));
    element.dispatchEvent(new PointerEvent("pointermove", { ...init, clientY: init.clientY + 40 }));
    element.dispatchEvent(new PointerEvent("pointercancel", init));
  });

  await expect(page.getByRole("slider", { name: String(first?.text) })).toHaveAttribute(
    "aria-valuetext",
    "Sem resposta",
  );
});

test("o teclado também responde", async ({ page }) => {
  test.skip(test.info().project.name === "iphone", "O iPhone não tem teclado físico.");
  const context = await setup(page);
  await acceptConsent(page);
  const first = context.scaleQuestions[0];
  const slider = page.getByRole("slider", { name: String(first?.text) });

  await slider.focus();
  await page.keyboard.press("ArrowRight");

  await expect(slider).toHaveAttribute("aria-valuetext", "3,1");
  await expect.poll(() => savedValue(context.invitation.id, String(first?.id))).toBe("3.1");
});

test("o campo focado com Tab não fica escondido atrás do rodapé", async ({ page }) => {
  test.skip(test.info().project.name === "iphone", "O iPhone não tem teclado físico.");
  const context = await setup(page);
  await acceptConsent(page);
  await page.setViewportSize({ width: 800, height: 420 });

  const last = context.sections[0]?.questions.at(-1);
  await page.getByRole("slider", { name: String(last?.text) }).focus();

  const scale = page.getByTestId(`escala-${last?.id}`);
  await expect
    .poll(() =>
      scale.evaluate((element) => {
        const footer = document.querySelector("footer")?.getBoundingClientRect();
        return element.getBoundingClientRect().bottom <= (footer?.top ?? Infinity);
      }),
    )
    .toBe(true);
});

test("ao focar a barra pelo teclado, os números e o valor também aparecem", async ({ page }) => {
  test.skip(test.info().project.name === "iphone", "O iPhone não tem teclado físico.");
  const context = await createOpenInvitation();
  await seedDraft(context, "3.7", 3);
  await page.goto(`/q/${createInvitationToken(context.invitation.id, 1)}`);
  await expect(page.getByText("Seção 1 de 9")).toBeVisible();

  for (const question of context.sections[0]?.questions ?? []) {
    await page.getByRole("slider", { name: question.text }).focus();
    await expectQuestionFullyVisible(page, question.id);
  }
});

test("não avança com questões sem resposta", async ({ page }) => {
  await setup(page);
  await acceptConsent(page);

  await page.getByRole("button", { name: "Avançar" }).click();

  await expect(page.getByText("Falta responder 4 questões desta seção")).toBeVisible();
  await expect(page.getByText("Falta responder esta questão")).toHaveCount(4);
  await expect(page.getByText("Seção 1 de 9")).toBeVisible();
  await expectNoAccessibilityViolations(page);
});

for (const [position, index] of [
  ["abaixo", 3],
  ["acima", 0],
] as const) {
  test(`o aviso leva à questão em branco ${position}, inteira na tela`, async ({ page }) => {
    const context = await createOpenInvitation();
    const submission = await seedDraft(context);
    const questionId = String(context.sections[0]?.questions[index]?.id);
    await testDb.answer.deleteMany({ where: { submissionId: submission.id, questionId } });
    await page.goto(`/q/${createInvitationToken(context.invitation.id, 1)}`);
    await expect(page.getByText("Falta 1 resposta nesta seção")).toBeVisible();
    if (position === "acima") {
      await page.evaluate(() =>
        window.scrollTo({ top: document.body.scrollHeight, behavior: "instant" }),
      );
    }

    await press(page, "Avançar");

    await expect(page.getByText("Falta responder 1 questão desta seção")).toBeVisible();
    await expect(page.locator(`[id="${questionId}"]`)).toBeFocused();
    await expectQuestionFullyVisible(page, questionId);
  });
}

test("responder depois do aviso não move a tela sob o dedo", async ({ page }) => {
  const context = await setup(page);
  await acceptConsent(page);
  const [first, second] = context.scaleQuestions;
  const firstScale = page.getByTestId(`escala-${first?.id}`);
  const secondScale = page.getByTestId(`escala-${second?.id}`);

  await press(page, "Avançar");
  await expect(page.getByText("Falta responder esta questão")).toHaveCount(4);
  await expect(firstScale).toBeInViewport({ ratio: 1 });
  const firstTop = await settledTop(firstScale);
  const secondTop = await settledTop(secondScale);

  await page.getByRole("button", { name: "Marcar 4,0" }).first().click();

  await expect(page.getByText("Falta responder esta questão")).toHaveCount(3);
  await expect(page.getByText("Faltam 3 respostas nesta seção")).toBeVisible();
  expect(await settledTop(firstScale)).toBe(firstTop);
  expect(await settledTop(secondScale)).toBe(secondTop);
});

test("cada seção abre no topo, ao avançar e ao voltar", async ({ page }) => {
  const context = await createOpenInvitation();
  await seedDraft(context, "3.7", 8);
  await page.goto(`/q/${createInvitationToken(context.invitation.id, 1)}`);
  await expect(page.getByText("Seção 3 de 9")).toBeVisible();

  for (const [button, section] of [
    ["Voltar", 2],
    ["Voltar", 1],
    ["Avançar", 2],
    ["Avançar", 3],
  ] as const) {
    await page.evaluate(() =>
      window.scrollTo({ top: document.body.scrollHeight, behavior: "instant" }),
    );
    await press(page, button);

    await expect(page.getByText(`Seção ${section} de 9`)).toBeVisible();
    await settledTop(page.getByRole("heading", { level: 1 }));
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  }
});

test("retoma de onde parou, inclusive em outro aparelho", async ({ page, browser }) => {
  const context = await createOpenInvitation();
  await seedDraft(context, "3.7", 5);
  const url = `/q/${createInvitationToken(context.invitation.id, 1)}`;

  await page.goto(url);
  await expect(page.getByText("Seção 2 de 9")).toBeVisible();

  const other = await browser.newPage();
  await other.goto(`${test.info().project.use.baseURL}${url}`);
  await expect(other.getByText("Seção 2 de 9")).toBeVisible();
  await expect(other.getByRole("button", { name: "Aceito e quero começar" })).toHaveCount(0);
  await other.close();
});

test("fluxo completo: responde tudo, revisa, altera e envia", async ({ page }) => {
  test.setTimeout(120_000);
  const context = await setup(page);
  await acceptConsent(page);

  for (const [index, section] of context.sections.entries()) {
    await expect(page.getByText(`Seção ${index + 1} de 9`)).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(section.title);

    for (const question of section.questions) {
      if (question.type === "SCALE") await touchScale(page, question.id, 0.6);
      else {
        const comment = page.getByLabel(/fazer algum comentário/);
        await comment.fill("Comentário de teste");
        await expect(comment).toHaveValue("Comentário de teste");
      }
    }

    const isLast = index === context.sections.length - 1;
    await page.getByRole("button", { name: isLast ? "Revisar" : "Avançar" }).click();
  }

  await expect(page.getByRole("heading", { name: "Revise suas respostas" })).toBeVisible();
  await expect(page.getByText("Comentário de teste")).toBeVisible();
  await expect(page.getByText("3,4").first()).toBeVisible();
  await expectNoAccessibilityViolations(page);

  const firstSection = context.sections[0];
  await page.getByRole("button", { name: `Alterar ${firstSection?.title}`, exact: true }).click();
  await expect(page.getByText("Seção 1 de 9")).toBeVisible();
  await page.getByRole("button", { name: "Aumentar 0,1" }).first().click();
  await page.getByRole("button", { name: "Voltar à revisão" }).click();
  await expect(page.getByRole("heading", { name: "Revise suas respostas" })).toBeVisible();
  await expect(page.getByText("3,5").first()).toBeVisible();

  await page.getByRole("button", { name: "Enviar respostas" }).click();

  // A sinalização de conclusão que o artigo registrou como instável no Safari.
  await expect(page.getByRole("heading", { name: "Resposta enviada" })).toBeVisible();
  await expect(page.getByText("foi registrada. Obrigado por participar!")).toBeVisible();
  await expectNoAccessibilityViolations(page);

  const submission = await testDb.submission.findFirstOrThrow({
    where: { invitationId: context.invitation.id },
    include: { answers: true },
  });
  expect(submission.status).toBe("SUBMITTED");
  expect(submission.answers).toHaveLength(32);
  expect(submission.answers.filter((answer) => String(answer.scaleValue) === "3.4")).toHaveLength(
    30,
  );

  await expect
    .poll(() => readEmails().filter((email) => email.to === context.teacher.email).length)
    .toBe(1);
  const email = readEmails().find((item) => item.to === context.teacher.email);
  expect(email?.text).toContain("3,5");
  expect(email?.text).toContain("Comentário de teste");

  await page.reload();
  await expect(page.getByRole("heading", { name: "Resposta já enviada" })).toBeVisible();
});

test("o envio mostra erro e permite tentar de novo se a conexão falhar", async ({
  page,
  context: browserContext,
}) => {
  const context = await createOpenInvitation();
  await seedDraft(context);
  await page.goto(`/q/${createInvitationToken(context.invitation.id, 1)}`);
  await expect(page.getByRole("heading", { name: "Revise suas respostas" })).toBeVisible();

  await browserContext.setOffline(true);
  await page.getByRole("button", { name: "Enviar respostas" }).click();
  await expect(page.getByText("Não foi possível enviar.")).toBeVisible();
  expect(
    await testDb.submission.count({
      where: { invitationId: context.invitation.id, status: "SUBMITTED" },
    }),
  ).toBe(0);

  await browserContext.setOffline(false);
  await page.getByRole("button", { name: "Enviar respostas" }).click();
  await expect(page.getByRole("heading", { name: "Resposta enviada" })).toBeVisible();
});

test("o prazo encerrado durante o preenchimento é informado", async ({ page }) => {
  const context = await createOpenInvitation({ schoolName: "Escola Encerrada" });
  await seedDraft(context);
  await page.goto(`/q/${createInvitationToken(context.invitation.id, 1)}`);
  await expect(page.getByRole("heading", { name: "Revise suas respostas" })).toBeVisible();

  await testDb.round.update({
    where: { id: context.round.id },
    data: { closesAt: new Date(Date.now() - 1000) },
  });
  await page.getByRole("button", { name: "Enviar respostas" }).click();

  await expect(page.getByRole("heading", { name: "Prazo encerrado" })).toBeVisible();
  expect(
    await testDb.submission.count({
      where: { invitationId: context.invitation.id, status: "SUBMITTED" },
    }),
  ).toBe(0);
});

test("os dados do gestor não aparecem para o professor além do contato", async ({ page }) => {
  const context = await setup(page);
  await expect(page.getByRole("heading", { name: "Questionário TPACK.xs" })).toBeVisible();

  const html = await page.content();
  expect(html).not.toContain(context.school.id);
  expect(html).not.toContain(context.round.id);
  expect(html).not.toContain(context.teacher.email);
});
