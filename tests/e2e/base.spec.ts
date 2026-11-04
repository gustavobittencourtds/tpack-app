import { expect, test } from "@playwright/test";
import { testDb } from "../support/factories";
import { ADMIN_EMAIL, MANAGER_EMAIL, PENDING_MANAGER_EMAIL, SCHOOL_NAME } from "./accounts";
import { expectNoAccessibilityViolations, signIn, signOut } from "./helpers";

// O limite de tentativas de login é real nestes testes, e não pode vazar de um teste para outro.
test.beforeEach(async () => {
  await testDb.rateLimit.deleteMany();
});

test.afterAll(async () => {
  await testDb.$disconnect();
});

test("a página pública apresenta o sistema e é acessível", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { level: 1 })).toContainText("Da aplicação à análise");
  await expect(page.getByText("Questionário TPACK.xs para escolas")).toBeVisible();
  await expectNoAccessibilityViolations(page);

  await page.getByRole("main").getByRole("link", { name: "Solicitar acesso" }).click();
  await expect(page).toHaveURL(/\/cadastro$/);
});

test("a página de login é acessível", async ({ page }) => {
  await page.goto("/entrar");

  await expect(page.getByRole("heading", { name: "Entrar" })).toBeVisible();
  await expectNoAccessibilityViolations(page);
});

test("quem não entrou é levado ao login", async ({ page }) => {
  await page.goto("/painel");

  await expect(page).toHaveURL(/\/entrar$/);
});

test("senha errada mostra mensagem de erro", async ({ page }) => {
  await signIn(page, MANAGER_EMAIL, "senha-incorreta-123");

  await expect(page.getByText("E-mail ou senha incorretos.")).toBeVisible();
  await expect(page).toHaveURL(/\/entrar$/);
});

test("o login é bloqueado depois de muitas tentativas", async ({ page }) => {
  await page.goto("/entrar");
  await page.getByLabel("E-mail").fill(MANAGER_EMAIL);
  await page.getByLabel("Senha").fill("senha-incorreta-123");

  const submit = page.getByRole("button", { name: "Entrar" });
  for (let attempt = 1; attempt <= 5; attempt += 1) {
    await submit.click();
    await expect(page.getByText("E-mail ou senha incorretos.")).toBeVisible();
    await expect(submit).toBeEnabled();
  }

  await submit.click();
  await expect(page.getByText("Muitas tentativas.", { exact: false })).toBeVisible();
});

test("o gestor entra, vê a própria escola e sai", async ({ page }) => {
  await signIn(page, MANAGER_EMAIL);

  await expect(page).toHaveURL(/\/painel$/);
  await expect(page.getByRole("heading", { name: "Painel" })).toBeVisible();
  await expect(page.getByText(SCHOOL_NAME)).toBeVisible();
  await expectNoAccessibilityViolations(page);

  await signOut(page);

  await page.goto("/painel");
  await expect(page).toHaveURL(/\/entrar$/);
});

test("gestor de escola pendente aguarda aprovação", async ({ page }) => {
  await signIn(page, PENDING_MANAGER_EMAIL);

  await expect(page).toHaveURL(/\/aguardando-aprovacao$/);
  await expect(page.getByRole("heading", { name: "Cadastro em análise" })).toBeVisible();

  await page.goto("/painel");
  await expect(page).toHaveURL(/\/aguardando-aprovacao$/);
});

test("a área de administração só existe para o administrador", async ({ page }) => {
  await signIn(page, MANAGER_EMAIL);
  await expect(page).toHaveURL(/\/painel$/);

  const response = await page.goto("/admin");
  expect(response?.status()).toBe(404);
  await page.goto("/painel");
  await signOut(page);

  await signIn(page, ADMIN_EMAIL);
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole("heading", { name: "Administração" })).toBeVisible();
});
