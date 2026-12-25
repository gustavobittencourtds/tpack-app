import { expect, test, type Page } from "@playwright/test";
import { extractLink, readEmails } from "../support/emails";
import { createManager, createOpenInvitation, testDb } from "../support/factories";
import { ADMIN_EMAIL, MANAGER_EMAIL, TEST_PASSWORD } from "./accounts";
import { confirmEmail, expectNoAccessibilityViolations, signIn, signOut } from "./helpers";
import { createInvitationToken } from "@/modules/invitations/token";

const PASSWORD = "uma-senha-segura-123";
const NEW_PASSWORD = "uma-nova-senha-segura-456";

test.beforeEach(async () => {
  await testDb.rateLimit.deleteMany();
});

test.afterAll(async () => {
  await testDb.$disconnect();
});

function unique(prefix: string, projectName: string) {
  const id = `${prefix}-${projectName}-${Date.now()}`;
  return { email: `${id}@example.com`, schoolName: `Escola ${id}` };
}

async function submitRegistration(
  page: Page,
  { email, schoolName }: { email: string; schoolName: string },
) {
  await page.goto("/cadastro");
  await page.getByLabel("Nome da escola").fill(schoolName);
  await page.getByLabel("Seu nome").fill("Gestora de Teste");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Confirme a senha").fill(PASSWORD);
  await page.getByRole("button", { name: "Solicitar acesso" }).click();
}

const successMessage = "Solicitação recebida.";

test("cadastro, aprovação e primeiro acesso", async ({ page }, info) => {
  const account = unique("aprovada", info.project.name);

  await page.goto("/cadastro");
  await expectNoAccessibilityViolations(page);
  await submitRegistration(page, account);
  await expect(page.getByText(successMessage)).toBeVisible();

  // Sem confirmar o e-mail, não entra.
  await signIn(page, account.email, PASSWORD);
  await expect(page.getByText("Falta confirmar o seu e-mail.")).toBeVisible();
  await expect(page).toHaveURL(/\/entrar$/);

  await confirmEmail(page, account.email);
  await expectNoAccessibilityViolations(page);
  await signIn(page, account.email, PASSWORD);
  await expect(page).toHaveURL(/\/aguardando-aprovacao$/);
  await signOut(page);

  await signIn(page, ADMIN_EMAIL);
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByText(account.schoolName)).toBeVisible();
  await expectNoAccessibilityViolations(page);
  await page.getByRole("button", { name: `Aprovar ${account.schoolName}` }).click();
  await expect(
    page.getByRole("listitem").filter({ hasText: account.schoolName }).getByText("Aprovada em"),
  ).toBeVisible();
  await signOut(page);

  await expect
    .poll(
      () =>
        readEmails()
          .filter((email) => email.to === account.email)
          .at(-1)?.subject,
    )
    .toContain("aprovado");

  await signIn(page, account.email, PASSWORD);
  await expect(page).toHaveURL(/\/painel$/);
  await expect(page.getByText(account.schoolName)).toBeVisible();
});

test("o administrador é avisado de cada solicitação confirmada", async ({ page }, info) => {
  const account = unique("aviso", info.project.name);

  await submitRegistration(page, account);
  await expect(page.getByText(successMessage)).toBeVisible();
  await confirmEmail(page, account.email);

  await expect
    .poll(() => readEmails().some((email) => email.text.includes(account.schoolName)))
    .toBe(true);
  // Outros testes criam administradores. Todos são avisados, inclusive o padrão.
  const recipients = readEmails()
    .filter((email) => email.text.includes(account.schoolName))
    .map((email) => email.to);
  expect(recipients).toContain(ADMIN_EMAIL);
});

test("recusar pede confirmação e o gestor continua sem acesso", async ({ page }, info) => {
  const account = unique("recusada", info.project.name);
  await submitRegistration(page, account);
  await expect(page.getByText(successMessage)).toBeVisible();
  await confirmEmail(page, account.email);

  await signIn(page, ADMIN_EMAIL);
  await page.getByRole("button", { name: `Recusar ${account.schoolName}` }).click();
  await page.getByRole("button", { name: "Cancelar" }).click();
  await expect(page.getByRole("button", { name: `Aprovar ${account.schoolName}` })).toBeVisible();

  await page.getByRole("button", { name: `Recusar ${account.schoolName}` }).click();
  await page.getByRole("button", { name: `Confirmar recusa de ${account.schoolName}` }).click();
  await expect(
    page.getByRole("listitem").filter({ hasText: account.schoolName }).getByText("Recusada em"),
  ).toBeVisible();
  await signOut(page);

  await signIn(page, account.email, PASSWORD);
  await expect(page).toHaveURL(/\/aguardando-aprovacao$/);
  await expect(page.getByRole("heading", { name: "Cadastro não aprovado" })).toBeVisible();

  await page.goto("/painel");
  await expect(page).toHaveURL(/\/aguardando-aprovacao$/);
});

test("sem a confirmação do e-mail, o administrador não consegue aprovar", async ({
  page,
}, info) => {
  const account = unique("sem-confirmar", info.project.name);
  await submitRegistration(page, account);
  await expect(page.getByText(successMessage)).toBeVisible();

  await signIn(page, ADMIN_EMAIL);
  const item = page.getByRole("listitem").filter({ hasText: account.schoolName });
  await expect(item.getByText("Aguardando o gestor confirmar o e-mail.")).toBeVisible();
  await expect(item.getByRole("button", { name: "Recusar" })).toBeVisible();
  await expect(item.getByRole("button", { name: "Aprovar" })).toHaveCount(0);
});

test("um link de confirmação inválido explica o que fazer", async ({ page }) => {
  await page.goto("/confirmar-email");
  await expect(page.getByText("Este link não é válido.")).toBeVisible();

  await page.goto("/confirmar-email?token=adulterado");
  await page.getByRole("button", { name: "Confirmar e-mail" }).click();
  await expect(page.getByText("Este link não é válido ou já expirou.")).toBeVisible();
  await expectNoAccessibilityViolations(page);
});

test("suspender bloqueia o gestor e o questionário, e reativar libera", async ({
  page,
  browser,
}, info) => {
  const { schoolName } = unique("suspensa", info.project.name);
  const { user, password, invitation } = await createOpenInvitation({ schoolName });
  const surveyUrl = `/q/${createInvitationToken(invitation.id, 1)}`;
  const managerContext = await browser.newContext({ ...info.project.use });
  const manager = await managerContext.newPage();
  await signIn(manager, user.email, password);
  await expect(manager).toHaveURL(/\/painel$/);

  await signIn(page, ADMIN_EMAIL);
  await expect(page).toHaveURL(/\/admin$/);
  // A escola criada direto no banco não tem data de análise e pode estar fora das mais recentes.
  await page.getByLabel("Buscar por escola, gestor ou e-mail").fill(schoolName);
  await page.getByRole("button", { name: "Buscar" }).click();
  await page.getByRole("button", { name: `Suspender ${schoolName}` }).click();
  await expect(page.getByText("Nada é apagado.", { exact: false })).toBeVisible();
  await expectNoAccessibilityViolations(page);
  await page.getByRole("button", { name: "Cancelar" }).click();
  await page.getByRole("button", { name: `Suspender ${schoolName}` }).click();
  await page.getByRole("button", { name: `Confirmar suspensão de ${schoolName}` }).click();
  const item = page.getByRole("listitem").filter({ hasText: schoolName });
  await expect(item.getByText("Suspensa em")).toBeVisible();

  // A sessão já aberta perde o acesso na navegação seguinte.
  await manager.goto("/professores");
  await expect(manager).toHaveURL(/\/aguardando-aprovacao$/);
  await expect(manager.getByRole("heading", { name: "Acesso suspenso" })).toBeVisible();
  await expectNoAccessibilityViolations(manager);
  await manager.goto(surveyUrl);
  await expect(manager.getByRole("heading", { name: "Questionário pausado" })).toBeVisible();

  await page.getByRole("button", { name: `Reativar ${schoolName}` }).click();
  await expect(item.getByText("Aprovada em")).toBeVisible();
  await manager.goto("/painel");
  await expect(manager).toHaveURL(/\/painel$/);
  await manager.goto(surveyUrl);
  await expect(manager.getByRole("button", { name: "Aceito e quero começar" })).toBeVisible();
  await managerContext.close();
});

test("o formulário de cadastro mostra os erros e mantém o que foi digitado", async ({ page }) => {
  await page.goto("/cadastro");
  await page.getByLabel("Nome da escola").fill("Escola Digitada");
  await page.getByLabel("Seu nome").fill("Gestora");
  await page.getByLabel("E-mail").fill("invalido");
  await page.getByLabel("Senha", { exact: true }).fill("curta");
  await page.getByLabel("Confirme a senha").fill("outra");
  await page.getByRole("button", { name: "Solicitar acesso" }).click();

  await expect(page.getByText("Informe um e-mail válido.")).toBeVisible();
  await expect(page.getByText("As senhas não são iguais.")).toBeVisible();
  await expect(page.getByLabel("Nome da escola")).toHaveValue("Escola Digitada");
  await expect(page.getByLabel("E-mail")).toHaveAttribute("aria-invalid", "true");
  await expectNoAccessibilityViolations(page);
});

test("o cadastro não revela se o e-mail já existe", async ({ page }) => {
  await submitRegistration(page, { email: MANAGER_EMAIL, schoolName: "Escola Intrusa" });

  await expect(page.getByText(successMessage)).toBeVisible();
  expect(await testDb.school.count({ where: { name: "Escola Intrusa" } })).toBe(0);
});

test("recuperação de senha pelo link enviado por e-mail", async ({ page }, info) => {
  const { email } = unique("senha", info.project.name);
  await createManager({ email });

  await page.goto("/entrar");
  await page.getByRole("link", { name: "Esqueci a senha" }).click();
  await expect(page).toHaveURL(/\/esqueci-a-senha$/);
  await expectNoAccessibilityViolations(page);
  await page.getByLabel("E-mail").fill(email);
  await page.getByRole("button", { name: "Enviar link" }).click();
  await expect(page.getByText("Se este e-mail estiver cadastrado")).toBeVisible();
  await expect(page.getByText("Procure no spam")).toBeVisible();

  await expect.poll(() => readEmails().filter((item) => item.to === email).length).toBe(1);
  const message = readEmails().find((item) => item.to === email);
  const link = extractLink(String(message?.text), /http\S+reset-password\/\S+/);

  await page.goto(link);
  await expect(page).toHaveURL(/\/redefinir-senha\?token=/);
  await expectNoAccessibilityViolations(page);

  await page.getByLabel("Nova senha", { exact: true }).fill(NEW_PASSWORD);
  await page.getByLabel("Confirme a nova senha").fill("senha-diferente-789");
  await page.getByRole("button", { name: "Salvar nova senha" }).click();
  await expect(page.getByText("As senhas não são iguais.")).toBeVisible();

  await page.getByLabel("Confirme a nova senha").fill(NEW_PASSWORD);
  await page.getByRole("button", { name: "Salvar nova senha" }).click();
  await expect(page.getByText("Senha alterada.")).toBeVisible();

  await signIn(page, email, TEST_PASSWORD);
  await expect(page.getByText("E-mail ou senha incorretos.")).toBeVisible();
  await signIn(page, email, NEW_PASSWORD);
  await expect(page).toHaveURL(/\/painel$/);

  await signOut(page);
  await page.goto(link);
  await expect(page.getByText("Este link não é válido ou já expirou.")).toBeVisible();
});

test("link de redefinição sem token mostra como pedir outro", async ({ page }) => {
  await page.goto("/redefinir-senha");

  await expect(page.getByText("Este link não é válido ou já expirou.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Pedir um novo link" })).toBeVisible();
});

test("a apresentação ao lado do formulário fica à vista sem rolar a tela", async ({ page }) => {
  test.skip(Number(page.viewportSize()?.width) < 768, "O texto só existe em telas largas.");
  const headline = page.getByText("Conheça as competências da sua equipe e decida com dados.");
  const details = page.getByText("Sete dimensões do conhecimento docente");

  for (const viewport of [
    { width: 1280, height: 600 },
    { width: 768, height: 600 },
  ]) {
    await page.setViewportSize(viewport);
    for (const path of ["/cadastro", "/entrar", "/esqueci-a-senha", "/redefinir-senha"]) {
      await page.goto(path);
      await expect(headline).toBeInViewport({ ratio: 1 });
      await expect(details).toBeInViewport({ ratio: 1 });

      // No fim de um formulário longo, o texto continua ao lado dele.
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await expect(headline).toBeInViewport({ ratio: 1 });
      await expect(details).toBeInViewport({ ratio: 1 });
    }
  }
});

test("o gestor altera a própria senha", async ({ page }, info) => {
  const { email } = unique("conta", info.project.name);
  await createManager({ email });
  await signIn(page, email);
  await expect(page).toHaveURL(/\/painel$/);

  await page.getByRole("link", { name: "Minha conta" }).click();
  await expect(page).toHaveURL(/\/conta$/);
  await expectNoAccessibilityViolations(page);

  await page.getByLabel("Senha atual").fill("senha-errada-123");
  await page.getByLabel("Nova senha", { exact: true }).fill(NEW_PASSWORD);
  await page.getByLabel("Confirme a nova senha").fill(NEW_PASSWORD);
  await page.getByRole("button", { name: "Alterar senha" }).click();
  await expect(page.getByText("Não foi possível alterar.")).toBeVisible();

  await page.getByLabel("Senha atual").fill(TEST_PASSWORD);
  await page.getByRole("button", { name: "Alterar senha" }).click();
  await expect(page.getByText("Senha alterada.")).toBeVisible();

  await signOut(page);
  await signIn(page, email, NEW_PASSWORD);
  await expect(page).toHaveURL(/\/painel$/);
});
