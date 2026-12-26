import { expect, test, type Page } from "@playwright/test";
import { extractLink, readEmails } from "../support/emails";
import { testDb } from "../support/factories";
import { ADMIN_EMAIL } from "./accounts";
import { confirmEmail, expectNoAccessibilityViolations, signIn, signOut } from "./helpers";

test.beforeEach(async () => {
  await testDb.rateLimit.deleteMany();
});

test.afterAll(async () => {
  await testDb.$disconnect();
});

/** Falhas da política de segurança aparecem no console e quebrariam a página em silêncio. */
function watchSecurityPolicy(page: Page) {
  const violations: string[] = [];
  page.on("console", (message) => {
    if (/Content Security Policy|Refused to/i.test(message.text())) violations.push(message.text());
  });
  return violations;
}

function lastLinkTo(address: string, pattern: RegExp) {
  const email = readEmails()
    .filter((item) => item.to === address)
    .at(-1);
  return extractLink(String(email?.text), pattern);
}

test("fluxo completo: cadastro, aprovação, professores, rodada, resposta e relatório", async ({
  page,
  browser,
}, info) => {
  test.setTimeout(240_000);
  const violations = watchSecurityPolicy(page);
  const id = `${info.project.name}-${Date.now()}`;
  const managerEmail = `gestor-${id}@example.com`;
  const teacherEmail = `professora-${id}@example.com`;
  const schoolName = `Escola Completa ${id}`;
  const password = "uma-senha-segura-123";

  // 1. A escola pede acesso.
  await page.goto("/");
  await page.getByRole("main").getByRole("link", { name: "Solicitar acesso" }).click();
  await page.getByLabel("Nome da escola").fill(schoolName);
  await page.getByLabel("Seu nome").fill("Gestora Completa");
  await page.getByLabel("E-mail").fill(managerEmail);
  await page.getByLabel("Senha", { exact: true }).fill(password);
  await page.getByLabel("Confirme a senha").fill(password);
  await page.getByRole("button", { name: "Solicitar acesso" }).click();
  await expect(page.getByText("Solicitação recebida.")).toBeVisible();
  await confirmEmail(page, managerEmail);

  // 2. O administrador aprova.
  await signIn(page, ADMIN_EMAIL);
  await page.getByRole("button", { name: `Aprovar ${schoolName}` }).click();
  await expect(
    page.getByRole("listitem").filter({ hasText: schoolName }).getByText("Aprovada em"),
  ).toBeVisible();
  await signOut(page);

  // 3. A gestora entra e importa os professores.
  await signIn(page, managerEmail, password);
  await expect(page).toHaveURL(/\/painel$/);
  await expect(page.getByRole("heading", { name: "Comece pelos professores" })).toBeVisible();
  await page.getByRole("link", { name: "Importar CSV" }).click();
  await page.getByLabel("Arquivo CSV").setInputFiles({
    name: "professores.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(`nome;email;area\nProfessora Completa;${teacherEmail};Matemática\n`),
  });
  await page.getByRole("button", { name: "Ver prévia" }).click();
  await page.getByRole("button", { name: "Importar 1 professor" }).click();
  await expect(page.getByText("1 professor importado.")).toBeVisible();

  // 4. Envia a rodada.
  await page.goto("/rodadas/nova");
  await page.getByLabel("Título (opcional)").fill("Rodada de ponta a ponta");
  await page.getByRole("button", { name: "Selecionar todos" }).click();
  await page.getByRole("button", { name: "Enviar para 1 professor" }).click();
  await expect(page.getByText("Envio concluído: 1 e-mail enviado.")).toBeVisible();
  const roundUrl = page.url();

  // 5. A professora responde pelo link do e-mail, em outra sessão.
  const surveyLink = lastLinkTo(teacherEmail, /http\S+\/q\/\S+/);
  const teacher = await browser.newPage(info.project.use);
  const teacherViolations = watchSecurityPolicy(teacher);
  await teacher.goto(surveyLink);
  await teacher.getByRole("button", { name: "Aceito e quero começar" }).click();
  // O aceite só existe no banco depois que o servidor responde.
  await expect(teacher.getByText("Seção 1 de 9")).toBeVisible();

  const submission = await testDb.submission.findFirstOrThrow({
    where: { invitation: { teacher: { email: teacherEmail } } },
  });
  const questions = await testDb.question.findMany({
    where: { type: "SCALE", section: { instrument: { key: "tpack-xs-v1" } } },
    orderBy: [{ section: { position: "asc" } }, { position: "asc" }],
  });
  // As 31 escalas já foram testadas uma a uma. Aqui, só a primeira é tocada.
  await testDb.answer.createMany({
    data: questions.slice(1).map((question) => ({
      submissionId: submission.id,
      questionId: question.id,
      scaleValue: "3.8",
    })),
  });
  await teacher.reload();
  await expect(teacher.getByText("Seção 1 de 9")).toBeVisible();
  const scale = teacher.getByTestId(`escala-${questions[0]?.id}`);
  // Depois de recarregar, o navegador ainda rola de volta ao topo. tap() e click() esperam a barra
  // parar, e um toque em coordenadas medidas antes disso cairia fora dela.
  const hasTouch = await teacher.evaluate(() => navigator.maxTouchPoints > 0);
  if (hasTouch) await scale.tap();
  else await scale.click();
  await expect(teacher.getByText("Salvo automaticamente")).toBeVisible();
  await teacher.reload();
  await expect(teacher.getByRole("heading", { name: "Revise suas respostas" })).toBeVisible();
  await teacher.getByRole("button", { name: "Enviar respostas" }).click();
  await expect(teacher.getByRole("heading", { name: "Resposta enviada" })).toBeVisible();
  await teacher.close();

  // 6. A gestora vê o relatório e exporta.
  await page.goto(roundUrl);
  await expect(page.getByText("1 de 1 responderam (100%)")).toBeVisible();
  await page.getByRole("link", { name: "Resumo" }).click();
  await expect(page.getByRole("heading", { name: "Dimensões do TPACK" })).toBeVisible();
  await expectNoAccessibilityViolations(page);
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Exportar PDF" }).click();
  expect((await download).suggestedFilename()).toMatch(/\.pdf$/);

  await page.goto("/painel");
  await expect(page.getByRole("heading", { name: "Rodadas abertas" })).toBeVisible();
  await expect(page.getByText("1 de 1 responderam (100%)")).toBeVisible();
  await expectNoAccessibilityViolations(page);

  // A professora recebe a confirmação com a cópia das respostas.
  await expect
    .poll(() =>
      readEmails().some((email) => email.to === teacherEmail && /Recebemos/.test(email.subject)),
    )
    .toBe(true);

  expect([...violations, ...teacherViolations]).toEqual([]);
});

test("o guia público explica o modelo e é acessível", async ({ page }) => {
  const violations = watchSecurityPolicy(page);
  await page.goto("/");
  await page.getByRole("contentinfo").getByRole("link", { name: "O modelo TPACK" }).click();

  await expect(page).toHaveURL(/\/guia$/);
  await expect(page.getByRole("heading", { name: "Os sete construtos" })).toBeVisible();
  await expect(page.getByRole("img", { name: /três círculos/ })).toBeVisible();
  await expect(page.getByText("Schmid, Brianza e Petko (2020)", { exact: false })).toBeVisible();
  await expectNoAccessibilityViolations(page);
  expect(violations).toEqual([]);
});

test("o atalho para o conteúdo é o primeiro item do teclado", async ({ page }) => {
  test.skip(test.info().project.name !== "chromium", "Comportamento igual nos outros perfis.");
  await page.goto("/");

  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Pular para o conteúdo" });
  await expect(skip).toBeFocused();
  await expect(skip).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#conteudo$/);
});

test("as páginas trazem a política de segurança", async ({ page }) => {
  const response = await page.goto("/entrar");
  const policy = response?.headers()["content-security-policy"] ?? "";

  expect(policy).toContain("frame-ancestors 'none'");
  expect(policy).toContain("object-src 'none'");
  expect(policy).not.toContain("unsafe-eval");
});

test("o Better Auth só expõe os endpoints que as telas usam", async ({ request }) => {
  test.skip(test.info().project.name !== "chromium", "Não depende do navegador.");

  for (const path of ["update-user", "change-email", "delete-user", "list-sessions"]) {
    const response = await request.post(`/api/auth/${path}`, { data: {} });
    expect(response.status(), path).toBe(404);
  }
  const session = await request.get("/api/auth/get-session");
  expect(session.status()).toBe(200);
});
