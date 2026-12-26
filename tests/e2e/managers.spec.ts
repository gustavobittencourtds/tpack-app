import { expect, test, type Page } from "@playwright/test";
import { extractLink, readEmails } from "../support/emails";
import { addManager, createManager, testDb } from "../support/factories";
import { expectNoAccessibilityViolations, signIn, signOut } from "./helpers";

const PASSWORD = "senha-da-convidada-1";

test.beforeEach(async () => {
  await testDb.rateLimit.deleteMany();
});

test.afterAll(async () => {
  await testDb.$disconnect();
});

function guestEmail(projectName: string) {
  return `convidada-${projectName}-${Date.now()}@example.com`;
}

function inviteLink(email: string) {
  const message = readEmails()
    .filter(({ to }) => to === email)
    .at(-1);
  return extractLink(String(message?.text), /http\S+\/convite\?token=\S+/);
}

async function openAccount(page: Page, schoolName = "Escola da Gestão") {
  const manager = await createManager({ schoolName });
  await signIn(page, manager.user.email, manager.password);
  await expect(page).toHaveURL(/\/painel$/);
  await page.goto("/conta");
  return manager;
}

async function sendInvite(page: Page, email: string) {
  await page.getByLabel("E-mail de quem vai receber o convite").fill(email);
  await page.getByRole("button", { name: "Enviar convite" }).click();
  await expect(page.getByText(`Convite enviado para ${email}.`)).toBeVisible();
}

test("convida, a pessoa cria a conta e as duas usam a mesma escola", async ({ page }, info) => {
  const email = guestEmail(info.project.name);
  const manager = await openAccount(page);
  await sendInvite(page, email);
  await expect(page.getByText(/Convite pendente, vale até/)).toBeVisible();
  await expect(page.getByLabel("E-mail de quem vai receber o convite")).toHaveValue("");
  await expectNoAccessibilityViolations(page);
  await signOut(page);

  const link = inviteLink(email);
  await page.goto(link);
  await expect(page.getByRole("heading", { name: "Convite para a gestão" })).toBeVisible();
  await expect(page.getByText("Escola da Gestão")).toBeVisible();
  await expect(page.getByLabel("E-mail", { exact: true })).toHaveValue(email);
  await expectNoAccessibilityViolations(page);

  await page.getByLabel("Seu nome").fill("Pessoa Convidada");
  await page.getByLabel("Senha", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Confirme a senha").fill("diferente-da-outra");
  await page.getByRole("button", { name: "Criar conta e aceitar" }).click();
  await expect(page.getByText("As senhas não são iguais.")).toBeVisible();
  await expect(page.getByLabel("Seu nome")).toHaveValue("Pessoa Convidada");
  await page.getByLabel("Confirme a senha").fill(PASSWORD);
  await page.getByRole("button", { name: "Criar conta e aceitar" }).click();
  await expect(page.getByText("Conta criada.")).toBeVisible();

  await page.goto(link);
  await expect(page.getByText("Este convite não vale mais.")).toBeVisible();
  await expectNoAccessibilityViolations(page);

  await signIn(page, email, PASSWORD);
  await expect(page).toHaveURL(/\/painel$/);
  await page.goto("/conta");
  await expect(page.getByLabel("Nome da escola")).toHaveValue("Escola da Gestão");
  await expect(page.getByText(manager.user.email)).toBeVisible();
  await expect(page.getByText("Pessoa Convidada (você)")).toBeVisible();
});

test("cancela um convite, e o link deixa de valer", async ({ page }, info) => {
  const email = guestEmail(info.project.name);
  await openAccount(page);
  await sendInvite(page, email);

  await page.getByRole("button", { name: `Cancelar convite para ${email}` }).click();
  await expect(page.getByText(/Convite pendente/)).toHaveCount(0);

  await page.goto(inviteLink(email));
  await expect(page.getByText("Este convite não vale mais.")).toBeVisible();
});

test("quem já está em outra escola é avisado só ao abrir o link", async ({ page }, info) => {
  const other = await createManager({ email: guestEmail(info.project.name) });
  await openAccount(page);
  await sendInvite(page, other.user.email);

  await page.goto(inviteLink(other.user.email));
  await expect(page.getByText("Este e-mail já está ligado a uma escola")).toBeVisible();
  await expect(page.getByRole("button", { name: /aceitar/i })).toHaveCount(0);
});

test("remove uma pessoa, que perde o acesso na hora", async ({ page, browser }) => {
  const manager = await openAccount(page);
  const colleague = await addManager(manager.school.id);
  await testDb.user.update({
    where: { id: colleague.user.id },
    data: { name: "Pessoa que Saiu" },
  });
  const otherContext = await browser.newContext();
  const otherPage = await otherContext.newPage();
  await signIn(otherPage, colleague.user.email, colleague.password);
  await expect(otherPage).toHaveURL(/\/painel$/);

  await page.reload();
  // Ninguém remove a si.
  await expect(page.getByRole("button", { name: /^Remover/ })).toHaveCount(1);
  await page.getByRole("button", { name: "Remover Pessoa que Saiu" }).click();
  await expect(page.getByText("perde o acesso na hora")).toBeVisible();
  await expectNoAccessibilityViolations(page);
  await page.getByRole("button", { name: "Confirmar remoção de Pessoa que Saiu" }).click();
  await expect(page.getByText(colleague.user.email)).toHaveCount(0);

  await otherPage.goto("/professores");
  await expect(otherPage).toHaveURL(/\/aguardando-aprovacao$/);
  await expect(otherPage.getByRole("heading", { name: "Conta sem escola" })).toBeVisible();
  await expectNoAccessibilityViolations(otherPage);
  await otherContext.close();
});
